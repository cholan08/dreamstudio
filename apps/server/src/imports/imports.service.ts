import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import path from 'node:path';
import type { Readable } from 'node:stream';
import {
  ACCEPTED_IMPORT_EXTENSIONS,
  type ImportReport,
  type ImportSummary,
} from '@dreamstudio/shared';
import { ImportError } from '@dreamstudio/importer';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { ImportSyncService } from './import-sync.service';
import { ImportConverterService } from './import-converter.service';
import { toImportSummary } from './import.mapper';

/**
 * M1: hidden manufacturing parts are kept in the GLB so they can be switched on in the viewer
 * and checked visually. Turn off once the hide rules are confirmed.
 */
const INCLUDE_HIDDEN_PARTS = true;

export interface UploadedImportFile {
  originalname: string;
  buffer: Buffer;
}

@Injectable()
export class ImportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly converter: ImportConverterService,
    private readonly sync: ImportSyncService,
  ) {}

  /**
   * Adds a new import (next version) to a project: stores the upload, converts it in a
   * worker thread, stores the GLB, and records the result in the database.
   */
  async create(
    companyId: string,
    projectId: string,
    file: UploadedImportFile | undefined,
    userId: string | null = null,
  ): Promise<ImportSummary> {
    if (!file) {
      throw new BadRequestException(
        'Choose a Cabinet Vision export file (.zip or .vok) to import.',
      );
    }
    const extension = path.extname(file.originalname).toLowerCase();
    if (!(ACCEPTED_IMPORT_EXTENSIONS as readonly string[]).includes(extension)) {
      throw new BadRequestException(
        `"${file.originalname}" is not supported. Upload the Cabinet Vision export as .zip, .vok, .dae, or 3D .dxf.`,
      );
    }

    const project = await this.prisma.project.findFirst({ where: { id: projectId, companyId } });
    if (!project) throw new NotFoundException('Project not found.');

    const last = await this.prisma.import.findFirst({
      where: { projectId },
      orderBy: { version: 'desc' },
      select: { version: true },
    });
    const record = await this.prisma.import.create({
      data: { projectId, version: (last?.version ?? 0) + 1, fileName: file.originalname },
    });
    await this.storage.put(`imports/${record.id}/source${extension}`, file.buffer);

    let result;
    try {
      result = await this.converter.convert(
        file.buffer,
        { includeHiddenParts: INCLUDE_HIDDEN_PARTS },
        {
          format: extension === '.dxf' ? 'dxf' : extension === '.dae' ? 'dae' : 'archive',
          fileName: file.originalname,
        },
      );
    } catch (error) {
      const message =
        error instanceof ImportError
          ? error.message
          : 'The import failed because of an unexpected error.';
      await this.prisma.import.update({
        where: { id: record.id },
        data: { status: 'FAILED', error: message },
      });
      if (error instanceof ImportError) throw new BadRequestException(message);
      throw error;
    }

    await this.storage.put(`imports/${record.id}/model.glb`, result.glb);
    const updated = await this.prisma.import.update({
      where: { id: record.id },
      data: {
        status: 'READY',
        importerVersion: result.report.importerVersion,
        report: result.report as unknown as Prisma.InputJsonValue,
      },
    });
    await this.prisma.project.update({
      where: { id: projectId },
      data: { updatedAt: new Date() },
    });
    // Re-import: bring the designer's work over from the previous version.
    const sync = await this.sync.carryOverFromPrevious(record.id, userId);
    return { ...toImportSummary(updated), sync };
  }

  async getReport(companyId: string, id: string): Promise<ImportReport> {
    const record = await this.findOwned(companyId, id);
    if (!record.report) throw new NotFoundException('This import has no report.');
    return record.report as unknown as ImportReport;
  }

  async openModel(companyId: string, id: string): Promise<{ stream: Readable; size: number }> {
    const record = await this.findOwned(companyId, id);
    if (record.status !== 'READY') throw new NotFoundException('This import has no 3D model.');
    const file = await this.storage.openStream(`imports/${id}/model.glb`);
    if (!file) throw new NotFoundException('The 3D model file is missing.');
    return file;
  }

  /** An import that belongs to a project of this company. */
  private async findOwned(companyId: string, id: string) {
    const record = await this.prisma.import.findFirst({
      where: { id, project: { companyId } },
    });
    if (!record) throw new NotFoundException('Import not found.');
    return record;
  }
}
