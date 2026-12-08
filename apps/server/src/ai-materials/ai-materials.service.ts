import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { readDesignMaterials } from '@dreamstudio/importer';
import {
  normalizeSourceName,
  type ImportReport,
  type MaterialSuggestion,
  type MaterialSuggestions,
} from '@dreamstudio/shared';
import { AnthropicService } from '../ai/anthropic.service';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import {
  batchContent,
  libraryHash,
  libraryText,
  MATCH_INSTRUCTIONS,
  matchAnswerSchema,
  pickSources,
  storedSuggestionsSchema,
  toBatches,
  toSuggestions,
  type StoredSuggestions,
} from './material-match';

/**
 * AI material matching (Step A): Claude suggests a library material for each material of an
 * imported design. Suggestions are only stored; the designer accepts them one by one (a
 * remembered choice), so nothing changes a design without a click.
 */
@Injectable()
export class AiMaterialsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly claude: AnthropicService,
  ) {}

  /** The latest suggestions of this version (no AI call). */
  async get(companyId: string, importId: string): Promise<MaterialSuggestions | null> {
    const record = await this.findReady(companyId, importId);
    const stored = storedSuggestionsSchema.safeParse(record.materialSuggestions);
    if (!stored.success) return null;
    return this.withStale(stored.data, await this.library(companyId));
  }

  /** Asks Claude (one call per 40 materials) and stores the result. */
  async run(
    companyId: string,
    userId: string,
    importId: string,
    all: boolean,
  ): Promise<MaterialSuggestions> {
    const record = await this.findReady(companyId, importId);
    const library = await this.library(companyId);
    if (library.length === 0) {
      throw new BadRequestException(
        'The material library is empty. Add materials on the Materials page first.',
      );
    }
    const aliases = await this.prisma.materialAlias.findMany({
      where: { companyId },
      select: { sourceName: true },
    });
    const report = record.report as unknown as ImportReport | null;
    const { sources, skipped } = pickSources({
      design: await readDesignMaterials(await this.readModel(importId)),
      partsById: new Map(
        (report?.materials ?? []).map((material) => [material.id, material.parts]),
      ),
      rememberedNames: new Set(aliases.map((alias) => normalizeSourceName(alias.sourceName))),
      library,
      all,
    });

    const { text, refToId } = libraryText(library);
    const items: MaterialSuggestion[] = [];
    for (const batch of toBatches(sources)) {
      const answer = await this.claude.structured({
        companyId,
        userId,
        feature: 'MATERIAL_MATCH',
        refId: importId,
        system: [
          { type: 'text', text: MATCH_INSTRUCTIONS },
          // The library is the same for every call of this company: cached after the first.
          { type: 'text', text, cache_control: { type: 'ephemeral' } },
        ],
        content: batchContent(batch),
        schema: matchAnswerSchema,
      });
      items.push(...toSuggestions(answer, batch, refToId));
    }

    const stored: StoredSuggestions = {
      createdAt: new Date().toISOString(),
      libraryHash: libraryHash(library),
      skipped,
      items,
    };
    await this.prisma.import.update({
      where: { id: importId },
      data: { materialSuggestions: stored as unknown as Prisma.InputJsonValue },
    });
    return this.withStale(stored, library);
  }

  private withStale(
    stored: StoredSuggestions,
    library: Parameters<typeof libraryHash>[0],
  ): MaterialSuggestions {
    return {
      createdAt: stored.createdAt,
      stale: stored.libraryHash !== libraryHash(library),
      skipped: stored.skipped,
      items: stored.items,
    };
  }

  /** The company's library materials that can still be chosen. */
  private library(companyId: string) {
    return this.prisma.material.findMany({
      where: { companyId, archived: false },
      select: {
        id: true,
        name: true,
        code: true,
        brand: true,
        category: true,
        color: true,
        roughness: true,
        metalness: true,
        archived: true,
        updatedAt: true,
      },
    });
  }

  private async findReady(companyId: string, importId: string) {
    const record = await this.prisma.import.findFirst({
      where: { id: importId, project: { companyId } },
      select: { id: true, status: true, report: true, materialSuggestions: true },
    });
    if (!record) throw new NotFoundException('Import not found.');
    if (record.status !== 'READY') {
      throw new BadRequestException('This version has no 3D model yet.');
    }
    return record;
  }

  private async readModel(importId: string): Promise<Uint8Array> {
    const file = await this.storage.openStream(`imports/${importId}/model.glb`);
    if (!file) throw new NotFoundException('The 3D model file is missing.');
    const chunks: Buffer[] = [];
    for await (const chunk of file.stream) chunks.push(chunk as Buffer);
    return Buffer.concat(chunks);
  }
}
