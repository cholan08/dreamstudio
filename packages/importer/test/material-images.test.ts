import { Document, NodeIO } from '@gltf-transform/core';
import { describe, expect, it } from 'vitest';
import { readDesignMaterials } from '../src/material-images.js';

// Not a real picture: the reader passes the bytes on unchanged.
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

async function glbWithMaterials(): Promise<Uint8Array> {
  const doc = new Document();
  doc.createBuffer();
  const texture = doc
    .createTexture('oak.png')
    .setImage(PNG_BYTES)
    .setMimeType('image/png')
    .setURI('oak.png');
  doc
    .createMaterial('8355 Sf Leon Wood Light')
    .setBaseColorFactor([1, 1, 1, 1])
    .setBaseColorTexture(texture)
    .setExtras({ cvMaterialId: 'MAT-1', cvColor: '#C8A070' });
  // Linear 0.21586 = sRGB 128 / 255 (#808080).
  doc
    .createMaterial('Wall paint')
    .setBaseColorFactor([0.21586, 0.21586, 0.21586, 1])
    .setExtras({ cvMaterialId: 'MAT-2', cvColor: null });
  doc.createMaterial('Default').setExtras({ cvMaterialId: null });
  return new NodeIO().writeBinary(doc);
}

describe('readDesignMaterials', () => {
  it('reads name, colour and texture of every Cabinet Vision material', async () => {
    const materials = await readDesignMaterials(await glbWithMaterials());
    expect(materials).toHaveLength(2);

    const [oak, paint] = materials;
    expect(oak).toMatchObject({ id: 'MAT-1', name: '8355 Sf Leon Wood Light', color: '#c8a070' });
    expect(oak!.texture?.mimeType).toBe('image/png');
    expect([...oak!.texture!.bytes]).toEqual([...PNG_BYTES]);

    expect(paint).toMatchObject({
      id: 'MAT-2',
      name: 'Wall paint',
      color: '#808080',
      texture: null,
    });
  });
});
