import { describe, expect, it } from 'vitest';
import {
  batchContent,
  libraryHash,
  libraryText,
  MAX_IMAGE_BYTES,
  pickSources,
  toBatches,
  toSuggestions,
  usableImage,
  type DesignMaterialInput,
  type LibraryEntry,
  type SourceToMatch,
} from '../src/ai-materials/material-match';

const at = new Date('2026-12-01T00:00:00Z');
const entry = (id: string, name: string, code: string | null = null): LibraryEntry => ({
  id,
  name,
  code,
  brand: code ? 'Merino' : null,
  category: 'WOOD',
  color: '#c8a070',
  roughness: 0.6,
  metalness: 0,
  updatedAt: at,
});
const jpeg = (size = 10) => ({ bytes: new Uint8Array(size).fill(1), mimeType: 'image/jpeg' });
const design = (
  id: string,
  name: string,
  texture: DesignMaterialInput['texture'] = null,
): DesignMaterialInput => ({ id, name, color: '#ffffff', texture });

describe('libraryText', () => {
  it('lists the library in a stable order with short references', () => {
    const a = libraryText([entry('b-id', 'Walnut'), entry('a-id', 'Oak', '6467 SF')]);
    const b = libraryText([entry('a-id', 'Oak', '6467 SF'), entry('b-id', 'Walnut')]);
    expect(a.text).toBe(b.text); // same bytes → the prompt cache can be reused
    expect(a.refToId.get('M1')).toBe('a-id');
    expect(a.text).toContain('M1 | Oak | code 6467 SF | Merino | WOOD | #c8a070');
    expect(a.text).toContain('M2 | Walnut | no code | no brand');
  });
});

describe('libraryHash', () => {
  it('changes when a material is added or edited, not when the order changes', () => {
    const one = [entry('a', 'Oak'), entry('b', 'Walnut')];
    expect(libraryHash(one)).toBe(libraryHash([...one].reverse()));
    expect(libraryHash(one)).not.toBe(libraryHash([...one, entry('c', 'Ash')]));
    expect(libraryHash(one)).not.toBe(
      libraryHash([one[0]!, { ...one[1]!, updatedAt: new Date('2026-12-02T00:00:00Z') }]),
    );
  });
});

describe('pickSources', () => {
  const library = [{ id: 'oak', code: '6467 SF', archived: false }];

  it('sends one entry per name and skips remembered choices and decor-code matches', () => {
    const { sources, skipped } = pickSources({
      design: [
        design('1', 'Leon Wood Light', jpeg()),
        design('2', '  leon   wood LIGHT '), // same name → same entry
        design('3', '18mm - 6467 SF'), // decor code in the library
        design('4', 'Wall Paint'), // remembered
        design('5', 'Black Granite'),
        design('6', '   '), // no name
      ],
      partsById: new Map([
        ['1', 10],
        ['2', 5],
      ]),
      rememberedNames: new Set(['wall paint']),
      library,
      all: false,
    });
    expect(sources.map((source) => source.sourceName)).toEqual([
      'Leon Wood Light',
      'Black Granite',
    ]);
    expect(sources[0]!.parts).toBe(15);
    expect(sources[0]!.image?.mediaType).toBe('image/jpeg');
    expect(sources[1]!.image).toBeNull();
    expect(skipped).toBe(2);
  });

  it('includes already matched materials when asked for all', () => {
    const { sources, skipped } = pickSources({
      design: [design('3', '18mm - 6467 SF'), design('4', 'Wall Paint')],
      partsById: new Map(),
      rememberedNames: new Set(['wall paint']),
      library,
      all: true,
    });
    expect(sources).toHaveLength(2);
    expect(skipped).toBe(0);
  });
});

describe('usableImage', () => {
  it('only passes picture types Claude reads, up to the size limit', () => {
    expect(usableImage(jpeg())?.mediaType).toBe('image/jpeg');
    expect(usableImage({ bytes: new Uint8Array(4), mimeType: 'image/bmp' })).toBeNull();
    expect(usableImage(jpeg(MAX_IMAGE_BYTES + 1))).toBeNull();
    expect(usableImage(null)).toBeNull();
  });
});

const source = (name: string, imageBytes = 0): SourceToMatch => ({
  sourceName: name,
  color: '#ffffff',
  parts: 0,
  image: imageBytes ? { mediaType: 'image/png', bytes: new Uint8Array(imageBytes) } : null,
});

describe('toBatches', () => {
  it('splits by count and by picture bytes', () => {
    const many = Array.from({ length: 5 }, (_, i) => source(`S${i}`));
    expect(toBatches(many, 2).map((batch) => batch.length)).toEqual([2, 2, 1]);
    const heavy = [source('a', 60), source('b', 60), source('c', 10)];
    expect(toBatches(heavy, 40, 100).map((batch) => batch.length)).toEqual([1, 2]);
  });
});

describe('batchContent', () => {
  it('writes a numbered line per material, followed by its picture', () => {
    const blocks = batchContent([
      { ...source('Leon Wood Light', 3), parts: 12 },
      source('Wall Paint'),
    ]);
    expect(blocks.map((block) => block.type)).toEqual(['text', 'text', 'image', 'text']);
    expect(blocks[1]).toEqual({
      type: 'text',
      text: 'S1: name "Leon Wood Light", colour #ffffff, used on 12 parts',
    });
    expect(blocks[3]).toMatchObject({ text: 'S2: name "Wall Paint", colour #ffffff, no picture' });
    expect(blocks[2]).toMatchObject({ source: { media_type: 'image/png', data: 'AAAA' } });
  });
});

describe('toSuggestions', () => {
  const batch = [source('Leon Wood Light'), source('Black Granite'), source('Odd one')];
  const refToId = new Map([['M1', 'oak-id']]);

  it('maps references back and gives every material one row', () => {
    const suggestions = toSuggestions(
      {
        suggestions: [
          { source: 'S1', material: 'M1', confidence: 'high', reason: ' Same  decor. ' },
          { source: 'S2', material: null, confidence: 'low', reason: 'No stone in the library.' },
          { source: 'S3', material: 'M99', confidence: 'medium', reason: 'Made up.' },
          { source: 'S1', material: null, confidence: 'low', reason: 'Duplicate is ignored.' },
        ],
      },
      batch,
      refToId,
    );
    expect(suggestions).toEqual([
      {
        sourceName: 'Leon Wood Light',
        materialId: 'oak-id',
        confidence: 'high',
        reason: 'Same decor.',
      },
      {
        sourceName: 'Black Granite',
        materialId: null,
        confidence: 'low',
        reason: 'No stone in the library.',
      },
      {
        sourceName: 'Odd one',
        materialId: null,
        confidence: 'low',
        reason: 'No suitable material in the library.',
      },
    ]);
  });

  it('fills in materials the answer forgot', () => {
    const suggestions = toSuggestions({ suggestions: [] }, batch.slice(0, 1), refToId);
    expect(suggestions[0]).toMatchObject({ materialId: null, confidence: 'low' });
  });
});
