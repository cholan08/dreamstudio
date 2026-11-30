import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

/** True if the bytes start like a binary glTF (GLB) file. */
export function isGlb(bytes: Uint8Array): boolean {
  return (
    bytes.length > 12 &&
    bytes[0] === 0x67 &&
    bytes[1] === 0x6c &&
    bytes[2] === 0x54 &&
    bytes[3] === 0x46
  ); // "glTF"
}

/**
 * Width × height × depth of a GLB in millimetres (glTF units are metres).
 * Returns null when the file cannot be read (e.g. it uses a compression we do not decode).
 */
export async function measureGlb(bytes: Uint8Array): Promise<[number, number, number] | null> {
  try {
    await MeshoptDecoder.ready;
    const io = new NodeIO()
      .registerExtensions(ALL_EXTENSIONS)
      .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
    const document = await io.readBinary(bytes);
    const root = document.getRoot();
    const scene = root.getDefaultScene() ?? root.listScenes()[0];
    if (!scene) return null;
    const { min, max } = getBounds(scene);
    const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]].map((value) =>
      Math.round(value * 1000),
    );
    return size.every((value) => Number.isFinite(value) && value >= 0)
      ? (size as [number, number, number])
      : null;
  } catch {
    return null;
  }
}
