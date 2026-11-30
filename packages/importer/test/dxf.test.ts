import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  classifyLayer,
  convertCabinetVisionDxf,
  parseDxf,
  readableLayerName,
  readPartIndex,
} from '../src/index.js';

/** A DXF with one polyface box per entry (corner + size in inches) on the given layer. */
function dxfWithBoxes(
  boxes: { layer: string; at: [number, number, number]; size: [number, number, number] }[],
  extra: { placeholder?: boolean; insUnits?: number } = {},
): Uint8Array {
  const out: (string | number)[] = [];
  const pair = (code: number, value: string | number) => out.push(code, value);
  pair(0, 'SECTION');
  pair(2, 'HEADER');
  if (extra.insUnits !== undefined) {
    pair(9, '$INSUNITS');
    pair(70, extra.insUnits);
  }
  pair(0, 'ENDSEC');
  pair(0, 'SECTION');
  pair(2, 'ENTITIES');
  for (const box of boxes) {
    const [x, y, z] = box.at;
    const [w, d, h] = box.size;
    const corners = [
      [x, y, z],
      [x + w, y, z],
      [x + w, y + d, z],
      [x, y + d, z],
      [x, y, z + h],
      [x + w, y, z + h],
      [x + w, y + d, z + h],
      [x, y + d, z + h],
    ];
    pair(0, 'POLYLINE');
    pair(8, box.layer);
    pair(66, 1);
    pair(70, 64);
    for (const [cx, cy, cz] of corners) {
      pair(0, 'VERTEX');
      pair(8, box.layer);
      pair(10, cx!);
      pair(20, cy!);
      pair(30, cz!);
      pair(70, 192);
    }
    if (extra.placeholder) {
      pair(0, 'VERTEX');
      pair(10, '6.805646932775976e+38');
      pair(20, '6.805646932775976e+38');
      pair(30, '6.805646932775976e+38');
      pair(70, 192);
    }
    const faces = [
      [1, 4, 3, 2],
      [5, 6, 7, 8],
      [1, 2, 6, 5],
      [2, 3, 7, 6],
      [3, 4, 8, 7],
      [4, 1, 5, -8],
    ];
    if (extra.placeholder) faces.push([1, 2, 9, 0]); // uses the placeholder: skipped
    for (const face of faces) {
      pair(0, 'VERTEX');
      pair(10, 0);
      pair(20, 0);
      pair(30, 0);
      pair(70, 128);
      face.forEach((index, k) => pair(71 + k, index));
    }
    pair(0, 'SEQEND');
  }
  pair(0, 'ENDSEC');
  pair(0, 'EOF');
  return new TextEncoder().encode(out.join('\r\n'));
}

describe('DXF layers', () => {
  it('sorts layers into boards, banding, hardware and parts to hide', () => {
    expect(classifyLayer('18mm_-_6467_SF___16mm_MR___6467_SF')).toBe('board');
    expect(classifyLayer('0_8_X_22mm_-_3041_-_Banding')).toBe('banding');
    expect(classifyLayer('18mm_Hettich_minifix-CVI')).toBe('connector');
    expect(classifyLayer('18mm_Dowel__8mm_-_CVI')).toBe('connector');
    expect(classifyLayer('8645i_SENSYS_CRANK_0')).toBe('hinge');
    expect(classifyLayer('Ignore_this_plate')).toBe('ignore');
    expect(classifyLayer('Matte_Wall')).toBe('wall');
    expect(classifyLayer('MATERIAL_NOT_ASSIGNED')).toBe('unassigned');
  });

  it('turns layer names into readable material names', () => {
    expect(readableLayerName('18mm_-_6467_SF___16mm_MR___6467_SF')).toBe(
      '18mm - 6467 SF / 16mm MR / 6467 SF',
    );
  });
});

describe('DXF import', () => {
  const board = '18mm_-_6467_SF___16mm_MR___6467_SF';

  it('reads polyface meshes, skips placeholder vertices, and assumes inches', () => {
    const parsed = parseDxf(
      new TextDecoder().decode(
        dxfWithBoxes([{ layer: board, at: [0, 0, 0], size: [10, 20, 30] }], { placeholder: true }),
      ),
    );
    expect(parsed.unitMetres).toBe(0.0254);
    expect(parsed.unitsFromFile).toBe(false);
    expect(parsed.placeholderVertices).toBe(1);
    expect(parsed.skippedFaces).toBe(1);
    expect(parsed.document.geometries.size).toBe(1);
  });

  it('uses the units from the header when given', () => {
    const parsed = parseDxf(
      new TextDecoder().decode(
        dxfWithBoxes([{ layer: board, at: [0, 0, 0], size: [100, 100, 100] }], { insUnits: 4 }),
      ),
    );
    expect(parsed.unitMetres).toBe(0.001);
    expect(parsed.unitsFromFile).toBe(true);
  });

  it('converts to a GLB in metres, Y up, with layer materials and hidden hardware', async () => {
    const { glb, report } = await convertCabinetVisionDxf(
      dxfWithBoxes([
        { layer: board, at: [0, 0, 0], size: [10, 20, 30] },
        { layer: '18mm_Hettich_minifix-CVI', at: [1, 1, 1], size: [1, 1, 1] },
      ]),
      'test.dxf',
    );
    expect(report.parts).toEqual({ total: 2, included: 1, hiddenByDefault: 1 });
    // 10 × 20 × 30 inches, Z up → width 10, height 30, depth 20 inches.
    const [width, height, depth] = report.boundsMetres.size;
    expect(width).toBeCloseTo(0.254, 3);
    expect(height).toBeCloseTo(0.762, 3);
    expect(depth).toBeCloseTo(0.508, 3);
    expect(report.warnings[0]).toMatch(/inches were assumed/);

    const index = await readPartIndex(glb);
    expect(index.parts).toHaveLength(1);
    expect(index.parts[0]).toMatchObject({
      category: 'BOARD',
      materialName: '18mm - 6467 SF / 16mm MR / 6467 SF',
    });
  });

  it('refuses a DXF without 3D parts', () => {
    expect(() => parseDxf('0\r\nSECTION\r\n2\r\nENTITIES\r\n0\r\nENDSEC\r\n0\r\nEOF')).toThrow(
      /no 3D parts/,
    );
  });
});

// The client's sample files are confidential and only exist on the developer's machine.
const KITCHEN_DXF = fileURLToPath(
  new URL('../../../samples/cabinet-vision-kitchen-01/dxf.dxf', import.meta.url),
);
const require = createRequire(import.meta.url);
const validator = require('gltf-validator') as {
  validateBytes(data: Uint8Array): Promise<{ issues: { numErrors: number; numWarnings: number } }>;
};

describe.skipIf(!existsSync(KITCHEN_DXF))('sample kitchen DXF', () => {
  it('matches the size of the kitchen .vok and gives a valid GLB', async () => {
    const { glb, report } = await convertCabinetVisionDxf(readFileSync(KITCHEN_DXF), 'dxf.dxf');
    const [, height, depth] = report.boundsMetres.size;
    expect(height).toBeCloseTo(2.72, 2);
    expect(depth).toBeCloseTo(5.0, 2);
    expect(report.boundsMetres.min[0]).toBeCloseTo(-3.514, 2);
    const validation = await validator.validateBytes(glb);
    expect(validation.issues.numErrors).toBe(0);
  }, 120_000);
});
