import { describe, expect, it } from 'vitest';
import { currentHint } from './CameraDock';

const base = {
  mode: 'orbit' as const,
  placing: null,
  selectedItemKind: null,
  selectedCount: 0,
};
const actions = (hint: ReturnType<typeof currentHint>) =>
  hint.keys.map(([keys, action]) => `${keys.join('+')} ${action}`);

describe('instruction line', () => {
  it('tells what to do first, then the helpful keys', () => {
    const orbit = currentHint(base);
    expect(orbit.title).toBe('Click a part to select it');
    expect(actions(orbit)).toContain('Ctrl+Click whole cabinet');

    const parts = currentHint({ ...base, selectedCount: 3 });
    expect(parts.title).toBe('Pick a material on the left — or drag one onto a part');
    expect(actions(parts)).toEqual(['Shift+Click add a part', 'O open doors', 'Esc clear']);
  });

  it('changes with what is happening', () => {
    expect(currentHint({ ...base, mode: 'walk' }).title).toBe('Walk through the room');
    expect(currentHint({ ...base, placing: { kind: 'window' } }).title).toBe(
      'Click on a wall where the window goes',
    );
    expect(currentHint({ ...base, placing: { kind: 'panel' } }).title).toBe(
      'Click on a wall where the wall panel goes',
    );
    expect(actions(currentHint({ ...base, selectedItemKind: 'object' }))).toContain('R turn');
    expect(actions(currentHint({ ...base, selectedItemKind: 'light' }))).toEqual([
      'Ctrl+D copy',
      'Del delete',
      'Esc done',
    ]);
  });
});
