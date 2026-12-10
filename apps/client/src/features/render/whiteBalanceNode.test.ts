// The real output material, imported by path (the package index also loads the denoiser, which
// needs a browser). Plain JS without its own types there.
// @ts-expect-error -- no declaration file for this path
import { RenderToScreenNodeMaterial } from '../../../node_modules/three-gpu-pathtracer/src/webgpu/materials/RenderToScreenMaterial.js';
import { describe, expect, it } from 'vitest';
import { addWhiteBalance } from './whiteBalanceNode';

describe('addWhiteBalance', () => {
  it("wraps the path tracer's real output material with neutral gains", () => {
    const material = new RenderToScreenNodeMaterial();
    const before = material.colorNode;
    const version = material.version;
    const gains = addWhiteBalance(material as never);
    expect(gains?.value.toArray()).toEqual([1, 1, 1]);
    expect(material.colorNode).not.toBe(before);
    expect(material.version).toBeGreaterThan(version); // needsUpdate
  });

  it('does nothing without a colour node', () => {
    expect(addWhiteBalance({ colorNode: null, needsUpdate: false })).toBeNull();
  });
});
