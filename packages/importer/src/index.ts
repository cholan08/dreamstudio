/**
 * Cabinet Vision → GLB importer.
 *
 * Input:  a Cabinet Vision export ZIP (`.dae` + `images/`); a `.vok` file is the same ZIP.
 * Output: a GLB in metres (Y-up, one node per part) + an import report.
 * Pipeline and rules: docs/TECH-STACK.md §6.
 */
import type { ImportReport } from '@dreamstudio/shared';
import { archiveResolver, basename, cleanReference, readArchive } from './archive.js';
import { buildParts, type BuildOptions } from './build.js';
import { parseCollada } from './collada/parse.js';
import type { ColladaDocument } from './collada/types.js';
import { parseDxf } from './dxf.js';
import { ImportError } from './errors.js';
import { writeGlb, type TextureFile } from './gltf.js';
import { toWebImage } from './images.js';
import { describeMaterials } from './materials.js';
import { IMPORTER_VERSION } from './version.js';

export { ImportError } from './errors.js';
export { HIDDEN_BY_DEFAULT_CATEGORIES, parsePartName } from './names.js';
export { IMPORTER_VERSION } from './version.js';
export { classifyLayer, parseDxf, readableLayerName } from './dxf.js';
export { readDesignMaterials, type DesignMaterial } from './material-images.js';
export {
  carryOverScene,
  MATCH_TOLERANCE_M,
  matchParts,
  readPartIndex,
  type CarryOverResult,
  type PartIndex,
  type PartRecord,
} from './sync.js';

export interface ConvertSettings extends BuildOptions {
  /** Compress the GLB geometry with meshopt (much smaller downloads). */
  compress: boolean;
}

export type ConvertOptions = Partial<ConvertSettings>;

export const DEFAULT_OPTIONS: ConvertSettings = {
  includeHiddenParts: false,
  smallHoleMaxMm: 50,
  creaseAngleDeg: 30,
  compress: true,
};

export interface ConvertResult {
  glb: Uint8Array;
  report: ImportReport;
}

export interface DaeInput {
  /** File name of the .dae (for the report). */
  daeName: string;
  daeText: string;
  /** Returns the bytes of a file referenced by the .dae (relative path), or null. */
  readFile: (relativePath: string) => Uint8Array | null;
}

/** Converts a Cabinet Vision export ZIP / .vok. */
export async function convertCabinetVisionArchive(
  archive: Uint8Array,
  options: ConvertOptions = {},
): Promise<ConvertResult> {
  const started = performance.now();
  const { daeName, daeBytes, files } = readArchive(archive);
  const daeText = new TextDecoder('utf-8').decode(daeBytes);
  return convert({ daeName, daeText, readFile: archiveResolver(files, daeName) }, options, started);
}

/** Converts a loose .dae file whose textures are read through `readFile`. */
export async function convertCabinetVisionDae(
  input: DaeInput,
  options: ConvertOptions = {},
): Promise<ConvertResult> {
  return convert(input, options, performance.now());
}

/**
 * Converts a Cabinet Vision 3D DXF (polyface meshes on layers named after the board build-up).
 * No textures: parts get a plain colour per layer, and library materials by decor code.
 */
export async function convertCabinetVisionDxf(
  dxf: Uint8Array,
  fileName: string,
  options: ConvertOptions = {},
): Promise<ConvertResult> {
  const started = performance.now();
  const parsed = parseDxf(new TextDecoder('latin1').decode(dxf));
  return convertDocument(
    parsed.document,
    { daeName: fileName, daeText: '', readFile: () => null },
    options,
    started,
    parsed.warnings,
  );
}

async function convert(
  input: DaeInput,
  options: ConvertOptions,
  started: number,
): Promise<ConvertResult> {
  let doc;
  try {
    doc = parseCollada(input.daeText);
  } catch (error) {
    const reason = error instanceof Error ? error.message.split('\n')[0] : String(error);
    throw new ImportError(
      `The .dae file could not be read (${reason}). Export it again from Cabinet Vision.`,
    );
  }
  if (doc.geometries.size === 0) throw new ImportError('The .dae file contains no 3D geometry.');
  return convertDocument(doc, input, options, started, []);
}

async function convertDocument(
  doc: ColladaDocument,
  input: DaeInput,
  options: ConvertOptions,
  started: number,
  sourceWarnings: string[],
): Promise<ConvertResult> {
  const settings: ConvertSettings = { ...DEFAULT_OPTIONS, ...options };
  const warnings: string[] = [...sourceWarnings];
  if (doc.asset.author !== 'CV') {
    warnings.push(
      `This file does not look like a Cabinet Vision export (author: "${doc.asset.author ?? 'none'}"). The result may be wrong.`,
    );
  }

  const materials = describeMaterials(doc);
  const build = buildParts(
    doc,
    settings,
    (id) => (id ? materials.get(id)?.uvMode : undefined) ?? 'repeats',
  );
  warnings.push(...build.warnings);
  if (build.degeneratePolygons > 0) {
    warnings.push(`${build.degeneratePolygons} zero-size faces were skipped.`);
  }

  // Textures referenced by the materials. BMP / TGA pictures are converted to PNG.
  const textures = new Map<string, TextureFile>();
  const missing: string[] = [];
  const unreadable: string[] = [];
  const checked = new Set<string>();
  for (const material of materials.values()) {
    if (!material.imageId || !material.texturePath || checked.has(material.imageId)) continue;
    checked.add(material.imageId);
    const reference = cleanReference(material.texturePath);
    const fileName = basename(reference);
    const bytes =
      input.readFile(reference) ?? input.readFile(`images/${fileName}`) ?? input.readFile(fileName);
    if (!bytes) {
      missing.push(fileName);
      continue;
    }
    const image = toWebImage(bytes, fileName);
    if (image.ok) textures.set(material.imageId, image.image);
    else unreadable.push(fileName);
  }
  if (missing.length > 0) {
    warnings.push(
      `${missing.length} texture picture(s) were not included, so those materials show a plain colour instead of wood, stone or tiles. Import the whole export folder (the .dae with its images folder) to get them.`,
    );
  }
  if (unreadable.length > 0) {
    warnings.push(
      `${unreadable.length} texture image(s) could not be read (${unreadable.slice(0, 5).join(', ')}${unreadable.length > 5 ? ', …' : ''}). Save them as JPG or PNG in Cabinet Vision's material library and export again.`,
    );
  }

  const min = build.boundsMin;
  const max = build.boundsMax;
  const round = (value: number) => Math.round(value * 1000) / 1000;

  const report: ImportReport = {
    importerVersion: IMPORTER_VERSION,
    source: {
      daeFile: basename(input.daeName),
      author: doc.asset.author,
      revision: doc.asset.revision,
      unitMetres: doc.asset.unitMetres,
      upAxis: doc.asset.upAxis,
    },
    parts: {
      total: build.totalParts,
      included: build.parts.length,
      hiddenByDefault: [...build.categories.values()]
        .filter((category) => category.hiddenByDefault)
        .reduce((sum, category) => sum + category.parts, 0),
    },
    categories: [...build.categories.entries()]
      .map(([code, stats]) => ({ code, ...stats }))
      .sort((a, b) => a.code.localeCompare(b.code)),
    materials: [...materials.values()].map((material) => ({
      id: material.id,
      name: material.name,
      texture: material.texturePath ? basename(cleanReference(material.texturePath)) : null,
      color: material.colorHex,
      transparent: material.transparent,
      parts: build.materialUse.get(material.id) ?? 0,
    })),
    textures: { found: textures.size, missing: [...missing, ...unreadable] },
    holes: { filled: build.holesFilled, kept: build.holesKept, fillMaxMm: settings.smallHoleMaxMm },
    triangles: [...build.categories.values()].reduce(
      (sum, category) => sum + category.triangles,
      0,
    ),
    boundsMetres: {
      min: [round(min[0]), round(min[1]), round(min[2])],
      max: [round(max[0]), round(max[1]), round(max[2])],
      size: [round(max[0] - min[0]), round(max[1] - min[1]), round(max[2] - min[2])],
    },
    warnings,
    durationMs: 0,
  };

  const glb = await writeGlb({
    parts: build.parts,
    materials,
    textures,
    sceneExtras: { dreamstudio: { importerVersion: IMPORTER_VERSION, source: report.source } },
    compress: settings.compress,
  });

  report.durationMs = Math.round(performance.now() - started);
  return { glb, report };
}
