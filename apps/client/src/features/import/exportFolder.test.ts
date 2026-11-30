import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { pickExportFiles, zipExportFolder } from './exportFolder';

const entry = (path: string, size = 10) => ({ path, size });

describe('pickExportFiles', () => {
  it('takes the design and its images, and skips other files', () => {
    const picked = pickExportFiles([
      entry('Kitchen/Kitchen.dae'),
      entry('Kitchen/images/wood.jpg'),
      entry('Kitchen/images/stone.PNG'),
      entry('Kitchen/notes.txt'),
      entry('Kitchen/thumbs.db'),
    ]);
    expect(picked.dae.path).toBe('Kitchen/Kitchen.dae');
    expect(picked.images.map((file) => file.path)).toEqual([
      'Kitchen/images/wood.jpg',
      'Kitchen/images/stone.PNG',
    ]);
    expect(picked.folderName).toBe('Kitchen');
  });

  it('explains a folder without a design, or with several', () => {
    expect(() => pickExportFiles([entry('Folder/images/wood.jpg')])).toThrow(/no \.dae file/);
    expect(() => pickExportFiles([entry('F/a.dae'), entry('F/b.dae')])).toThrow(/2 \.dae files/);
  });
});

describe('zipExportFolder', () => {
  it('packs the design and images with their folder paths', async () => {
    const file = (path: string, text: string) =>
      Object.assign(new File([text], path.split('/').pop()!), { webkitRelativePath: path });
    const zip = await zipExportFolder([
      file('Kitchen/Kitchen.dae', '<COLLADA/>'),
      file('Kitchen/images/wood.jpg', 'jpg-bytes'),
      file('Kitchen/readme.txt', 'skip me'),
    ]);
    expect(zip.name).toBe('Kitchen.zip');
    const entries = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    expect(Object.keys(entries).sort()).toEqual(['Kitchen/Kitchen.dae', 'Kitchen/images/wood.jpg']);
    expect(new TextDecoder().decode(entries['Kitchen/Kitchen.dae'])).toBe('<COLLADA/>');
  });
});
