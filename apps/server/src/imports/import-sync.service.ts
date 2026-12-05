import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { carryOverScene, readPartIndex } from '@dreamstudio/importer';
import { sceneDataSchema, type ImportSync } from '@dreamstudio/shared';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';

/**
 * Re-import sync (M8): moves the editor work of one version (materials per part, lighting,
 * furniture, views) onto another version of the same project. Parts are matched by ID, or by
 * type + place + size, so it works even if Cabinet Vision renumbers its parts.
 */
@Injectable()
export class ImportSyncService {
  private readonly logger = new Logger(ImportSyncService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  /**
   * After a new version is converted: carry over from the newest earlier version that has
   * saved work. Never fails the import — problems are only logged.
   */
  async carryOverFromPrevious(importId: string, userId: string | null): Promise<ImportSync | null> {
    try {
      const target = await this.prisma.import.findUnique({ where: { id: importId } });
      if (!target) return null;
      const source = await this.prisma.import.findFirst({
        where: {
          projectId: target.projectId,
          status: 'READY',
          version: { lt: target.version },
          scene: { isNot: null },
        },
        orderBy: { version: 'desc' },
        select: { id: true },
      });
      if (!source) return null;
      return await this.carryOver(source.id, importId, userId);
    } catch (error) {
      this.logger.error(`Carrying work over to import ${importId} failed`, error as Error);
      return null;
    }
  }

  /** Replaces the target version's saved work with the source version's, matched part by part. */
  async carryOver(
    fromImportId: string,
    toImportId: string,
    userId: string | null,
    companyId?: string,
  ): Promise<ImportSync> {
    if (fromImportId === toImportId) throw new BadRequestException('Choose another version.');
    const [from, to] = await Promise.all([
      this.prisma.import.findUnique({
        where: { id: fromImportId },
        include: { scene: true, project: { select: { companyId: true } } },
      }),
      this.prisma.import.findUnique({ where: { id: toImportId } }),
    ]);
    if (
      !from ||
      !to ||
      from.projectId !== to.projectId ||
      (companyId !== undefined && from.project.companyId !== companyId)
    ) {
      throw new NotFoundException('Version not found.');
    }
    if (from.status !== 'READY' || to.status !== 'READY') {
      throw new BadRequestException('Both versions must be converted.');
    }
    const oldData = sceneDataSchema.safeParse(from.scene?.data);
    if (!oldData.success)
      throw new BadRequestException(`Version ${from.version} has no saved work.`);

    const [oldGlb, newGlb] = await Promise.all([
      this.readModel(fromImportId),
      this.readModel(toImportId),
    ]);
    const [oldIndex, newIndex] = await Promise.all([readPartIndex(oldGlb), readPartIndex(newGlb)]);
    const result = carryOverScene(oldData.data, oldIndex, newIndex);

    const sync: ImportSync = {
      fromImportId,
      fromVersion: from.version,
      parts: result.parts,
      materials: result.materials,
      furniture: result.furniture,
      lights: result.lights,
      views: result.views,
      ceilings: result.ceilings,
      windows: result.windows,
      wallPanels: result.wallPanels,
      createdAt: new Date().toISOString(),
    };
    const json = result.data as unknown as Prisma.InputJsonValue;
    await this.prisma.$transaction([
      this.prisma.scene.upsert({
        where: { importId: toImportId },
        create: { importId: toImportId, data: json, updatedById: userId },
        update: { data: json, updatedById: userId },
      }),
      this.prisma.import.update({
        where: { id: toImportId },
        data: { sync: sync as unknown as Prisma.InputJsonValue },
      }),
    ]);
    return sync;
  }

  private async readModel(importId: string): Promise<Uint8Array> {
    const file = await this.storage.openStream(`imports/${importId}/model.glb`);
    if (!file) throw new NotFoundException('The 3D model of a version is missing.');
    const chunks: Buffer[] = [];
    for await (const chunk of file.stream) chunks.push(chunk as Buffer);
    return Buffer.concat(chunks);
  }
}
