import { Vector3 } from 'three';
import { uniform, vec4 } from 'three/tsl';
import type { Node } from 'three/webgpu';

/** The material that draws the path tracer's picture (colour = linear, before tone mapping). */
export interface OutputMaterial {
  colorNode: Node<'vec4'> | null;
  needsUpdate: boolean;
}

/** White-balance gains on the GPU: set `value` (red, green, blue) at any time. */
export interface WhiteBalanceGains {
  value: Vector3;
}

/**
 * Multiplies the colour of the tracer's output material by white-balance gains, before the
 * renderer's tone mapping (as a camera does). Returns the gains to set, or null when the material
 * has no colour node to wrap.
 */
export function addWhiteBalance(material: OutputMaterial): WhiteBalanceGains | null {
  if (!material.colorNode) return null;
  const gains = uniform(new Vector3(1, 1, 1));
  const color = material.colorNode;
  material.colorNode = vec4(color.rgb.mul(gains), color.a);
  material.needsUpdate = true;
  return gains;
}
