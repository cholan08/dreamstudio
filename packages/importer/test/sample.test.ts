import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { convertCabinetVisionArchive } from '../src/index.js';

// The client's sample files are confidential and only exist on the developer's machine
// (samples/ is git-ignored), so this test is skipped anywhere else.
const SAMPLE = fileURLToPath(
  new URL('../../../samples/cabinet-vision-kitchen-01/vortek.vok', import.meta.url),
);

const require = createRequire(import.meta.url);
const validator = require('gltf-validator') as {
  validateBytes(data: Uint8Array): Promise<{ issues: { numErrors: number; numWarnings: number } }>;
};

describe.skipIf(!existsSync(SAMPLE))('sample kitchen (cabinet-vision-kitchen-01)', () => {
  it('converts to a valid GLB with the expected size and parts', async () => {
    const { glb, report } = await convertCabinetVisionArchive(readFileSync(SAMPLE));

    expect(report.source.author).toBe('CV');
    expect(report.parts.total).toBe(2318);
    expect(report.parts.included).toBe(871);
    expect(report.parts.hiddenByDefault).toBe(1447);
    expect(report.textures.missing).toEqual([]);
    expect(report.holes).toEqual({ filled: 1178, kept: 84, fillMaxMm: 50 });

    const [width, height, depth] = report.boundsMetres.size;
    expect(width).toBeCloseTo(5.5, 1);
    expect(height).toBeCloseTo(2.72, 1);
    expect(depth).toBeCloseTo(5.0, 1);

    const validation = await validator.validateBytes(glb);
    expect(validation.issues.numErrors).toBe(0);
    expect(validation.issues.numWarnings).toBe(0);
  }, 120_000);
});
