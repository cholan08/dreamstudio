import { z } from 'zod';

/** Multipart form field name for uploads to `POST /api/imports`. */
export const IMPORT_FILE_FIELD = 'file';

/** File types the importer accepts: a Cabinet Vision export ZIP (a `.vok` file is the same ZIP). */
/**
 * ZIP / .vok = Cabinet Vision COLLADA + images (best; the client can also pick the export folder,
 * which the browser zips); .dae = COLLADA alone (no textures); .dxf = Cabinet Vision 3D DXF.
 */
export const ACCEPTED_IMPORT_EXTENSIONS = ['.zip', '.vok', '.dae', '.dxf'] as const;

const vec3Schema = z.tuple([z.number(), z.number(), z.number()]);

/** Summary of one import, produced by `packages/importer`. */
export const importReportSchema = z.object({
  importerVersion: z.string(),
  source: z.object({
    daeFile: z.string(),
    author: z.string().nullable(),
    revision: z.string().nullable(),
    unitMetres: z.number(),
    upAxis: z.string(),
  }),
  parts: z.object({
    /** Parts in the Cabinet Vision file. */
    total: z.number(),
    /** Parts written to the GLB. */
    included: z.number(),
    /** Parts hidden by default (manufacturing detail). */
    hiddenByDefault: z.number(),
  }),
  categories: z.array(
    z.object({
      code: z.string(),
      parts: z.number(),
      triangles: z.number(),
      hiddenByDefault: z.boolean(),
    }),
  ),
  materials: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      texture: z.string().nullable(),
      color: z.string(),
      transparent: z.boolean(),
      parts: z.number(),
    }),
  ),
  textures: z.object({
    found: z.number(),
    missing: z.array(z.string()),
  }),
  holes: z.object({
    filled: z.number(),
    kept: z.number(),
    fillMaxMm: z.number(),
  }),
  triangles: z.number(),
  boundsMetres: z.object({
    min: vec3Schema,
    max: vec3Schema,
    size: vec3Schema,
  }),
  warnings: z.array(z.string()),
  durationMs: z.number(),
});

export type ImportReport = z.infer<typeof importReportSchema>;

export const importStatusSchema = z.enum(['PROCESSING', 'READY', 'FAILED']);
export type ImportStatus = z.infer<typeof importStatusSchema>;

/**
 * One import (version) of a project. Returned by `POST /api/projects/:id/imports`
 * and listed in `GET /api/projects/:id`.
 */
/**
 * What was carried over from an earlier version when this version was imported (re-import sync).
 * Parts match by Cabinet Vision ID + size, or by type + place + size, or as moved (same type,
 * size and material).
 */
export const importSyncSchema = z.object({
  fromImportId: z.string(),
  fromVersion: z.number().int(),
  parts: z.object({
    /** Parts in the new version. */
    total: z.number().int(),
    sameId: z.number().int(),
    samePlace: z.number().int(),
    moved: z.number().int(),
    /** Parts with no match in the old version. */
    added: z.number().int(),
    /** Old parts with no match in the new version. */
    removed: z.number().int(),
  }),
  materials: z.object({
    /** Material choices copied to the new version. */
    carried: z.number().int(),
    /** Choices left behind (their part was removed, or the file material no longer exists). */
    dropped: z.number().int(),
  }),
  furniture: z.number().int(),
  lights: z.number().int(),
  views: z.number().int(),
  /** False ceilings and windows copied (missing in syncs made before Session 15). */
  ceilings: z.number().int().default(0),
  windows: z.number().int().default(0),
  wallPanels: z.number().int().default(0),
  createdAt: z.string(),
});
export type ImportSync = z.infer<typeof importSyncSchema>;

/** `POST /api/imports/:id/carry-over` */
export const carryOverRequestSchema = z.object({ fromImportId: z.string().uuid() });
export type CarryOverRequest = z.infer<typeof carryOverRequestSchema>;

export const importSummarySchema = z.object({
  id: z.string(),
  projectId: z.string(),
  /** 1 for the first import of a project, 2 after the first re-import, … */
  version: z.number().int(),
  fileName: z.string(),
  status: importStatusSchema,
  /** Why the import failed (shown to the user). */
  error: z.string().nullable(),
  createdAt: z.string(),
  report: importReportSchema.nullable(),
  /** Set when work was carried over from an earlier version (M8). */
  sync: importSyncSchema.nullable().default(null),
});

export type ImportSummary = z.infer<typeof importSummarySchema>;

/**
 * Metadata stored on every part node of an imported GLB
 * (glTF node `extras`, which three.js exposes as `object.userData`).
 */
export interface ImportedPartInfo {
  kind: 'part';
  /** Cabinet Vision part ID from the node name, e.g. `Sh1234abcd`. Stability across exports is not yet verified. */
  partId: string | null;
  /** Cabinet Vision category code from the node name, e.g. `WALL`, `CT`, `S_DSLAB`. */
  category: string;
  /** Original Cabinet Vision node ID. */
  cvNodeId: string;
  /** True for manufacturing detail (drill holes, bores, dados) that customers never see. */
  hiddenByDefault: boolean;
  /** ID of the Cabinet Vision assembly (cabinet, wall run…) this part belongs to. */
  assemblyId: string | null;
}
