import type { ImportReport, ImportSync, ImportSummary } from '@dreamstudio/shared';
import type { Import } from '../generated/prisma/client';

/** Database row → API shape (packages/shared). */
export function toImportSummary(record: Import): ImportSummary {
  return {
    id: record.id,
    projectId: record.projectId,
    version: record.version,
    fileName: record.fileName,
    status: record.status,
    error: record.error,
    createdAt: record.createdAt.toISOString(),
    report: (record.report as ImportReport | null) ?? null,
    sync: (record.sync as ImportSync | null) ?? null,
  };
}
