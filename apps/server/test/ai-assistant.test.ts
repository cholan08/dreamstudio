import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { assistantResponseSchema, type AssistantScene } from '@dreamstudio/shared';
import {
  assistantAnswerSchema,
  furnitureText,
  normalizeHex,
  requestContent,
  sceneText,
  toCommands,
  type AssistantAnswer,
} from '../src/ai-assistant/assistant-prompt';

const scene: AssistantScene = {
  roomSizeM: [4.2, 2.7, 3.6],
  units: { base: 10, upper: 9, tall: 0, appliances: 4 },
  groups: [
    { id: 'base-doors', label: 'Base unit doors', parts: 40, material: 'Oak (library)' },
    { id: 'walls', label: 'Walls', parts: 4, material: 'colour #ffffff matte' },
  ],
  selection: { parts: 0, description: 'nothing selected' },
  lighting: {
    mood: null,
    sunOn: true,
    switches: [
      { group: 'ceiling', lights: 6, on: true, dimPercent: 100 },
      { group: 'pendant', lights: 0, on: true, dimPercent: 100 },
    ],
  },
  ceilings: ['flat'],
  windows: 1,
  wallPanels: 0,
  outsideView: 'garden',
  furniture: ['Bar stool', 'Bar stool'],
};

const command = (
  patch: Partial<AssistantAnswer['commands'][number]>,
): AssistantAnswer['commands'][number] => ({
  action: 'lightRoom',
  target: null,
  materialRef: null,
  color: null,
  finish: null,
  mood: null,
  group: null,
  on: null,
  dimPercent: null,
  cabinetLights: null,
  ceiling: null,
  outsideScene: null,
  furnitureRef: null,
  ...patch,
});

const materials = new Map([['M1', 'mat-walnut']]);
const furniture = new Map([['F1', 'model-plant']]);

describe('furnitureText', () => {
  it('lists models in a stable order with references and sizes', () => {
    const { text, refToId } = furnitureText([
      { id: 'b', name: 'Plant', category: 'PLANT', widthMm: 400, heightMm: 1200, depthMm: 400 },
      { id: 'a', name: 'Stool', category: 'SEATING', widthMm: null, heightMm: null, depthMm: null },
    ]);
    expect(refToId.get('F1')).toBe('a');
    expect(refToId.get('F2')).toBe('b');
    expect(text).toContain('F1 | Stool | SEATING | size unknown');
    expect(text).toContain('F2 | Plant | PLANT | 400 × 1200 × 400 mm');
  });

  it('says when the library is empty', () => {
    expect(furnitureText([]).text).toContain('empty');
  });
});

describe('sceneText / requestContent', () => {
  it('describes the room, groups and only light groups that have lights', () => {
    const text = sceneText(scene);
    expect(text).toContain('4.2 m wide, 3.6 m deep, 2.7 m high');
    expect(text).toContain('base-doors | Base unit doors | 40 | Oak (library)');
    expect(text).toContain('ceiling (6 lights, on at 100 %)');
    expect(text).not.toContain('pendant (');
    expect(text).toContain('Selection: nothing selected.');
  });

  it('puts earlier turns before the request', () => {
    const content = requestContent(
      scene,
      [
        { role: 'designer', text: 'make it cosy' },
        { role: 'assistant', text: 'Evening mood is on.' },
      ],
      'now darker fronts',
    );
    expect(content.indexOf('Designer: make it cosy')).toBeLessThan(
      content.indexOf('now darker fronts'),
    );
    expect(content).toContain('You: Evening mood is on.');
  });
});

describe('normalizeHex', () => {
  it('accepts 6 and 3 digit colours with or without #', () => {
    expect(normalizeHex('#AABBCC')).toBe('#aabbcc');
    expect(normalizeHex('abc')).toBe('#aabbcc');
    expect(normalizeHex('walnut')).toBeNull();
    expect(normalizeHex(null)).toBeNull();
  });
});

describe('toCommands', () => {
  it('turns references into IDs and drops unknown or incomplete commands', () => {
    const { commands, dropped } = toCommands(
      {
        reply: 'Done.',
        commands: [
          command({ action: 'material', target: 'base-doors', materialRef: 'm1' }),
          command({ action: 'material', target: 'base-doors', materialRef: 'M9' }),
          command({ action: 'material', target: null, materialRef: 'M1' }),
          command({ action: 'colour', target: 'walls', color: '#F0E0D0' }),
          command({ action: 'colour', target: 'walls', color: 'beige' }),
          command({ action: 'placeFurniture', furnitureRef: 'F1' }),
          command({ action: 'placeFurniture', furnitureRef: 'F2' }),
          command({ action: 'mood', mood: 'evening' }),
          command({ action: 'mood' }),
        ],
      },
      materials,
      furniture,
    );
    expect(dropped).toBe(5);
    expect(commands.map((item) => item.action)).toEqual([
      'material',
      'colour',
      'placeFurniture',
      'mood',
    ]);
    expect(commands[0]).toMatchObject({ target: 'base-doors', materialId: 'mat-walnut' });
    expect(commands[1]).toMatchObject({ color: '#f0e0d0', finish: 'matte' });
    expect(commands[2]?.modelId).toBe('model-plant');
    // Every command matches what the browser checks.
    expect(() =>
      assistantResponseSchema.parse({ reply: 'Done.', commands, dropped }),
    ).not.toThrow();
  });

  it('reads switches: dimmer clamped to 0–1, a dim level means on', () => {
    const { commands, dropped } = toCommands(
      {
        reply: '',
        commands: [
          command({ action: 'switch', group: 'pendant', dimPercent: 40 }),
          command({ action: 'switch', group: 'toe', on: false }),
          command({ action: 'switch', group: 'ceiling', dimPercent: 250 }),
          command({ action: 'switch', group: 'wall' }),
        ],
      },
      materials,
      furniture,
    );
    expect(dropped).toBe(1);
    expect(commands[0]).toMatchObject({ group: 'pendant', on: true, dim: 0.4 });
    expect(commands[1]).toMatchObject({ group: 'toe', on: false, dim: null });
    expect(commands[2]).toMatchObject({ dim: 1, on: true });
  });

  it('keeps at most 20 commands', () => {
    const many = Array.from({ length: 25 }, () => command({ action: 'lightRoom' }));
    const { commands, dropped } = toCommands({ reply: '', commands: many }, materials, furniture);
    expect(commands).toHaveLength(20);
    expect(dropped).toBe(5);
  });
});

describe('assistantAnswerSchema', () => {
  it('has no number or length limits (structured outputs would drop them)', () => {
    const json = JSON.stringify(z.toJSONSchema(assistantAnswerSchema));
    expect(json).not.toMatch(/"(minimum|maximum|minLength|maxLength|maxItems|pattern)"/);
  });
});
