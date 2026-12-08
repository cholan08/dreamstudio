import { z } from 'zod';
import {
  assistantActionSchema,
  assistantTargetSchema,
  cabinetLightKindSchema,
  ceilingTemplateSchema,
  colorFinishSchema,
  lightGroupSchema,
  lightingMoodSchema,
  MAX_ASSISTANT_COMMANDS,
  outsideSceneSchema,
  type AssistantCommand,
  type AssistantScene,
  type AssistantTurn,
} from '@dreamstudio/shared';

/**
 * Design assistant (Step B, docs/AI-PLAN.md): what is sent to Claude and how its answer becomes
 * editor commands. Pure (tested in test/ai-assistant.test.ts). One structured call per message:
 * the browser owns the design and its undo, so Claude only returns a reply and a command list.
 */

export const ASSISTANT_INSTRUCTIONS = `You are the design assistant inside a 3D presentation app for a kitchen and interior design company. A designer is preparing a room (designed in Cabinet Vision) to show to their customer, and types requests such as "make the cabinets dark walnut", "evening mood" or "add a plant".

You answer with a short reply and a list of commands. The app runs the commands as one step the designer can undo. You cannot change anything else.

Commands (set only the fields of the action; every other field is null):
- material: give a target a library material. Fields: target, materialRef (M1, M2, ... from the material library).
- colour: give a target a plain colour. Fields: target, color ("#rrggbb"), finish ("matte", "satin" or "gloss"). Use it for paint colours, or when no library material fits.
- resetMaterial: a target goes back to the material it has in the design file. Field: target.
- mood: morning, day, evening or night (sky, sun, light switches and the view outside together). Field: mood.
- switch: one group of lights on or off, and its dimmer. Fields: group, on (true / false), dimPercent (0 to 100, or null to keep it).
- lightRoom: replaces all lights with a good layout (downlights, LED under wall units and in the toe-kick). Only when asked to light the room, or when the room has no lights and the request needs some.
- cabinetLights: LED strips on every fitting cabinet. Field: cabinetLights ("under" = under wall units, "top" = above wall units, "inside" = inside the cabinets, "toe" = toe-kick under base units).
- ceiling: a false ceiling over the room (changes the one that is there). Field: ceiling ("flat", "border" = border with cove light, "tray" = two-step tray, "slats" = wooden slats).
- outsideView: the panorama seen through the windows. Field: outsideScene ("garden", "city", "sea", "hills", "evening", "night", or "none").
- placeFurniture: puts a model from the furniture library on a free spot of the floor. Field: furnitureRef (F1, F2, ... from the furniture library). The designer moves it afterwards.

Targets: "selection" (what the designer has selected; only when something is selected), or a group of the room: base-units, upper-units (wall units), tall-units, base-doors, upper-doors, tall-doors, base-body (base unit carcasses without doors), upper-body, handles, countertops, appliances, walls, floor, ceiling. Use only groups the room lists. "Cabinets" usually means the doors and bodies of base and wall units together; "fronts" or "shutters" means doors.

Rules:
- Use only references and values from the lists. When the designer names a material (oak, walnut, white marble), pick the closest library material; if nothing in the library is close, use a colour and say so.
- Windows and wall panels need a click on a wall: do not try; tell the designer to use the Walls tool.
- If the request is unclear, ask one short question and send no commands. If you cannot do it, say why in one sentence.
- Do only what was asked. At most ${MAX_ASSISTANT_COMMANDS} commands.
- Reply in one to three short sentences, in the designer's language, saying what you changed. Never claim a change that is not in the commands.`;

/** A furniture model as listed for Claude. */
export interface FurnitureEntry {
  id: string;
  name: string;
  category: string;
  widthMm: number | null;
  heightMm: number | null;
  depthMm: number | null;
}

/** The furniture library as text with short references (stable order, so it can be cached). */
export function furnitureText(models: readonly FurnitureEntry[]): {
  text: string;
  refToId: Map<string, string>;
} {
  const sorted = [...models].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const refToId = new Map<string, string>();
  const lines = sorted.map((model, index) => {
    const ref = `F${index + 1}`;
    refToId.set(ref, model.id);
    const size =
      model.widthMm && model.heightMm && model.depthMm
        ? `${model.widthMm} × ${model.heightMm} × ${model.depthMm} mm`
        : 'size unknown';
    return [ref, model.name, model.category, size].join(' | ');
  });
  const text =
    lines.length > 0
      ? ['Furniture library (ref | name | category | width × height × depth):', ...lines].join('\n')
      : 'Furniture library: empty (placeFurniture cannot be used).';
  return { text, refToId };
}

const pct = (value: number) => `${Math.round(value)} %`;

/** The room as text for Claude. */
export function sceneText(scene: AssistantScene): string {
  const lines: string[] = ['The room now:'];
  if (scene.roomSizeM) {
    const [w, h, d] = scene.roomSizeM;
    lines.push(
      `- Size inside: ${w.toFixed(1)} m wide, ${d.toFixed(1)} m deep, ${h.toFixed(1)} m high.`,
    );
  }
  const { base, upper, tall, appliances } = scene.units;
  lines.push(
    `- Cabinets: ${base} base units, ${upper} wall units, ${tall} tall units, ${appliances} appliances.`,
  );
  lines.push('- Groups (target | name | parts | what most parts show now):');
  for (const group of scene.groups) {
    lines.push(`  ${group.id} | ${group.label} | ${group.parts} | ${group.material}`);
  }
  lines.push(
    `- Selection: ${scene.selection.parts > 0 ? `${scene.selection.description} (${scene.selection.parts} parts)` : 'nothing selected'}.`,
  );
  const lighting = scene.lighting;
  lines.push(
    `- Lighting: mood ${lighting.mood ?? 'none (set by hand)'}; sun ${lighting.sunOn ? 'on' : 'off'}.`,
  );
  const switches = lighting.switches.filter((item) => item.lights > 0);
  lines.push(
    switches.length > 0
      ? `- Light groups: ${switches
          .map(
            (item) =>
              `${item.group} (${item.lights} lights, ${item.on ? `on at ${pct(item.dimPercent)}` : 'off'})`,
          )
          .join('; ')}.`
      : '- Light groups: the room has no lights yet.',
  );
  lines.push(
    `- False ceilings: ${scene.ceilings.length > 0 ? scene.ceilings.join(', ') : 'none'}.`,
  );
  lines.push(
    `- Windows: ${scene.windows}; wall panels: ${scene.wallPanels}; view outside: ${scene.outsideView}.`,
  );
  lines.push(
    `- Furniture in the room: ${scene.furniture.length > 0 ? scene.furniture.join(', ') : 'none'}.`,
  );
  return lines.join('\n');
}

/** The user turn: room, the last few turns as plain text, then the new request. */
export function requestContent(
  scene: AssistantScene,
  recent: readonly AssistantTurn[],
  message: string,
): string {
  const parts = [sceneText(scene)];
  if (recent.length > 0) {
    parts.push(
      [
        'Earlier in this conversation:',
        ...recent.map((turn) => `${turn.role === 'designer' ? 'Designer' : 'You'}: ${turn.text}`),
      ].join('\n'),
    );
  }
  parts.push(`The designer's request:\n${message}`);
  return parts.join('\n\n');
}

/**
 * Claude's answer. No number or length limits: structured outputs do not support them, so
 * values are checked and clamped in `toCommands`.
 */
export const assistantAnswerSchema = z.object({
  reply: z.string(),
  commands: z.array(
    z.object({
      action: assistantActionSchema,
      target: assistantTargetSchema.nullable(),
      materialRef: z.string().nullable(),
      color: z.string().nullable(),
      finish: colorFinishSchema.nullable(),
      mood: lightingMoodSchema.nullable(),
      group: lightGroupSchema.nullable(),
      on: z.boolean().nullable(),
      dimPercent: z.number().nullable(),
      cabinetLights: cabinetLightKindSchema.nullable(),
      ceiling: ceilingTemplateSchema.nullable(),
      outsideScene: outsideSceneSchema.nullable(),
      furnitureRef: z.string().nullable(),
    }),
  ),
});
export type AssistantAnswer = z.infer<typeof assistantAnswerSchema>;
type AnswerCommand = AssistantAnswer['commands'][number];

const EMPTY: Omit<AssistantCommand, 'action'> = {
  target: null,
  materialId: null,
  color: null,
  finish: null,
  mood: null,
  group: null,
  on: null,
  dim: null,
  cabinetLights: null,
  ceiling: null,
  outsideScene: null,
  modelId: null,
};

/** "#abc" / "abc123" → "#aabbcc" / "#abc123"; anything else → null. */
export function normalizeHex(value: string | null): string | null {
  if (!value) return null;
  const hex = value.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{6}$/.test(hex)) return `#${hex}`;
  if (/^[0-9a-f]{3}$/.test(hex)) return `#${[...hex].map((c) => c + c).join('')}`;
  return null;
}

/** One answer command → an editor command with IDs, or null when it cannot be used. */
function toCommand(
  command: AnswerCommand,
  materialRefs: ReadonlyMap<string, string>,
  furnitureRefs: ReadonlyMap<string, string>,
): AssistantCommand | null {
  const base = { ...EMPTY, action: command.action };
  switch (command.action) {
    case 'material': {
      const materialId = command.materialRef
        ? materialRefs.get(command.materialRef.trim().toUpperCase())
        : undefined;
      return command.target && materialId ? { ...base, target: command.target, materialId } : null;
    }
    case 'colour': {
      const color = normalizeHex(command.color);
      return command.target && color
        ? { ...base, target: command.target, color, finish: command.finish ?? 'matte' }
        : null;
    }
    case 'resetMaterial':
      return command.target ? { ...base, target: command.target } : null;
    case 'mood':
      return command.mood ? { ...base, mood: command.mood } : null;
    case 'switch': {
      if (!command.group) return null;
      const dim =
        command.dimPercent === null || !Number.isFinite(command.dimPercent)
          ? null
          : Math.min(1, Math.max(0, command.dimPercent / 100));
      // "Dim the pendants to 40 %" means on.
      const on = command.on ?? (dim === null ? null : dim > 0);
      return on === null && dim === null ? null : { ...base, group: command.group, on, dim };
    }
    case 'lightRoom':
      return base;
    case 'cabinetLights':
      return command.cabinetLights ? { ...base, cabinetLights: command.cabinetLights } : null;
    case 'ceiling':
      return command.ceiling ? { ...base, ceiling: command.ceiling } : null;
    case 'outsideView':
      return command.outsideScene ? { ...base, outsideScene: command.outsideScene } : null;
    case 'placeFurniture': {
      const modelId = command.furnitureRef
        ? furnitureRefs.get(command.furnitureRef.trim().toUpperCase())
        : undefined;
      return modelId ? { ...base, modelId } : null;
    }
  }
}

/** Claude's commands with library references turned into IDs; unusable ones are counted. */
export function toCommands(
  answer: AssistantAnswer,
  materialRefs: ReadonlyMap<string, string>,
  furnitureRefs: ReadonlyMap<string, string>,
): { commands: AssistantCommand[]; dropped: number } {
  const commands: AssistantCommand[] = [];
  let dropped = 0;
  for (const item of answer.commands) {
    const command =
      commands.length < MAX_ASSISTANT_COMMANDS
        ? toCommand(item, materialRefs, furnitureRefs)
        : null;
    if (command) commands.push(command);
    else dropped++;
  }
  return { commands, dropped };
}
