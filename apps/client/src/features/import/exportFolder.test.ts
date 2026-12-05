import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  designsIn,
  entriesFromFileList,
  matchTextures,
  planExport,
  readTextureReferences,
  textureReferences,
  zipExport,
} from './exportFolder';

const entry = (path: string, size = 10) => ({ path, size });
const file = (path: string, text: string) =>
  Object.assign(new File([text], path.split('/').pop()!), { webkitRelativePath: path });

const DAE = `<COLLADA><library_images>
<image id="wood"><init_from>images\\Oak_Natural.jpg</init_from></image>
<image id="tile"><init_from>images/Tile%202.BMP</init_from></image>
</library_images><library_effects><newparam><surface><init_from>wood</init_from></surface></newparam></library_effects></COLLADA>`;

describe('texture references', () => {
  it('finds picture files and skips image IDs', () => {
    expect(textureReferences(DAE)).toEqual(['images/Oak_Natural.jpg', 'images/Tile 2.BMP']);
  });

  it('reads them from a large file piece by piece', async () => {
    const padding = 'x'.repeat(200_000);
    const references = await readTextureReferences(new Blob([padding, DAE, padding]));
    expect(references).toEqual(['images/Oak_Natural.jpg', 'images/Tile 2.BMP']);
  });
});

describe('matchTextures', () => {
  it('takes only the pictures the design uses (any letter case) and names missing ones', () => {
    const files = [
      entry('Kitchen/Kitchen.dae'),
      entry('Kitchen/images/oak_natural.JPG'),
      entry('Kitchen/images/unused.jpg'),
      entry('Kitchen/notes.txt'),
    ];
    const { images, missing } = matchTextures(files[0]!, files, [
      'images/Oak_Natural.jpg',
      'images/Tile 2.BMP',
    ]);
    expect(images.map((image) => image.path)).toEqual(['Kitchen/images/oak_natural.JPG']);
    expect(missing).toEqual(['Tile 2.BMP']);
  });

  it('prefers pictures in the design’s own folder', () => {
    const files = [
      entry('Export/Bath/Bath.dae'),
      entry('Export/Kitchen/images/oak.jpg'),
      entry('Export/Bath/images/oak.jpg'),
    ];
    const { images } = matchTextures(files[0]!, files, ['images/oak.jpg']);
    expect(images.map((image) => image.path)).toEqual(['Export/Bath/images/oak.jpg']);
  });

  it('takes every picture of the folder when the design names none', () => {
    const files = [entry('K/K.dae'), entry('K/images/a.png'), entry('Other/b.png')];
    expect(matchTextures(files[0]!, files, []).images.map((image) => image.path)).toEqual([
      'K/images/a.png',
    ]);
  });
});

describe('designsIn', () => {
  it('lists the .dae files, largest first', () => {
    const designs = designsIn([entry('F/small.dae', 5), entry('F/a.jpg'), entry('F/big.DAE', 50)]);
    expect(designs.map((design) => design.path)).toEqual(['F/big.DAE', 'F/small.dae']);
  });
});

describe('planExport + zipExport', () => {
  it('packs the design and the pictures it uses with their folder paths', async () => {
    const entries = entriesFromFileList([
      file('Kitchen/Kitchen.dae', DAE),
      file('Kitchen/images/Oak_Natural.jpg', 'jpg-bytes'),
      file('Kitchen/images/old.jpg', 'not used'),
      file('Kitchen/readme.txt', 'skip me'),
    ]);
    const plan = await planExport(entries, designsIn(entries)[0]!);
    expect(plan.missing).toEqual(['Tile 2.BMP']);
    expect(plan.folderName).toBe('Kitchen');

    const zip = await zipExport(plan);
    expect(zip.name).toBe('Kitchen.zip');
    const unpacked = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    expect(Object.keys(unpacked).sort()).toEqual([
      'Kitchen/Kitchen.dae',
      'Kitchen/images/Oak_Natural.jpg',
    ]);
    expect(new TextDecoder().decode(unpacked['Kitchen/Kitchen.dae'])).toBe(DAE);
  });
});
