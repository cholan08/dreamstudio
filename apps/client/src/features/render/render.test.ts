import { beforeEach, describe, expect, it } from 'vitest';
import { RENDER_QUALITY, renderDimensions, type CameraView } from '@dreamstudio/shared';
import { directionFromLook, lookFromTarget, nextViewName } from '../editor/cameraViews';
import { useEditorStore } from '../editor/editorStore';
import { equirectDirectionToUv, equirectUvToDirection } from './environmentCapture';
import { DEFAULT_RENDER_FORM, RENDER_FORM_VERSION, readSavedForm } from './renderForm';
import { formatDuration, renderFileName, watermarkLayout } from './renderOutput';

describe('quality levels and remembered settings', () => {
  it('starts on Fast (64 samples); Standard and High are 2× and 8× the work', () => {
    expect(readSavedForm(null)).toEqual(DEFAULT_RENDER_FORM);
    expect(DEFAULT_RENDER_FORM.quality).toBe('draft');
    expect(RENDER_QUALITY.draft).toEqual({ label: 'Fast', samples: 64 });
    expect(RENDER_QUALITY.standard.samples).toBe(128);
    expect(RENDER_QUALITY.high.samples).toBe(512);
  });

  it('moves settings saved before the faster levels from Standard to Fast, once', () => {
    expect(readSavedForm({ quality: 'standard', size: '2k', watermark: false })).toEqual({
      ...DEFAULT_RENDER_FORM,
      size: '2k',
      watermark: false,
    });
    expect(readSavedForm({ quality: 'high' }).quality).toBe('high');
    const chosenSinceThen = { quality: 'standard', version: RENDER_FORM_VERSION };
    expect(readSavedForm(chosenSinceThen).quality).toBe('standard');
  });

  it('falls back to the defaults for anything unknown', () => {
    expect(
      readSavedForm({
        size: '8k',
        shape: 1,
        quality: 'ultra',
        denoise: 'yes',
        viewId: 3,
        version: 2,
      }),
    ).toEqual(DEFAULT_RENDER_FORM);
  });
});

describe('renderDimensions', () => {
  it('gives the usual sizes for wide images', () => {
    expect(renderDimensions('hd', 'wide')).toEqual({ width: 1920, height: 1080 });
    expect(renderDimensions('2k', 'wide')).toEqual({ width: 2560, height: 1440 });
    expect(renderDimensions('4k', 'wide')).toEqual({ width: 3840, height: 2160 });
  });

  it('keeps the short side for square and portrait images', () => {
    expect(renderDimensions('hd', 'square')).toEqual({ width: 1080, height: 1080 });
    expect(renderDimensions('hd', 'portrait')).toEqual({ width: 1080, height: 1350 });
    expect(renderDimensions('4k', 'portrait')).toEqual({ width: 2160, height: 2700 });
  });
});

describe('camera view maths', () => {
  it('looks along -Z with no turn or tilt', () => {
    const [x, y, z] = directionFromLook(0, 0);
    expect(x).toBeCloseTo(0);
    expect(y).toBeCloseTo(0);
    expect(z).toBeCloseTo(-1);
  });

  it('gets turn and tilt back from a target point', () => {
    for (const [yaw, pitch] of [
      [0.3, 0.1],
      [-2.5, -0.4],
      [Math.PI / 2, 0.8],
    ] as const) {
      const [dx, dy, dz] = directionFromLook(yaw, pitch);
      const look = lookFromTarget([1, 1.6, 2], [1 + dx, 1.6 + dy, 2 + dz]);
      expect(look.yaw).toBeCloseTo(yaw);
      expect(look.pitch).toBeCloseTo(pitch);
    }
  });

  it('limits the tilt like walk mode does', () => {
    expect(lookFromTarget([0, 0, 0], [0, 10, -0.01]).pitch).toBeCloseTo(1.4);
  });

  it('names new views with the first free number', () => {
    expect(nextViewName([])).toBe('View 1');
    expect(nextViewName([{ name: 'View 1' }, { name: 'view 3' }])).toBe('View 2');
  });
});

describe('flat environment image layout', () => {
  const close = (actual: number[], expected: number[]) =>
    actual.forEach((value, i) => expect(value).toBeCloseTo(expected[i]!, 6));

  it('maps the image centre to +X, the top to up, and u = 0.75 to +Z', () => {
    close(equirectUvToDirection(0.5, 0.5), [1, 0, 0]);
    close(equirectUvToDirection(0.3, 1), [0, 1, 0]);
    close(equirectUvToDirection(0.75, 0.5), [0, 0, 1]);
  });

  it('turns directions back into the same image point', () => {
    for (const [u, v] of [
      [0.1, 0.2],
      [0.5, 0.5],
      [0.9, 0.8],
      [0.33, 0.05],
    ] as const) {
      close(equirectDirectionToUv(equirectUvToDirection(u, v)), [u, v]);
    }
  });
});

describe('render output helpers', () => {
  it('scales the watermark with the image and keeps it inside', () => {
    const small = watermarkLayout(1920, 1080);
    const large = watermarkLayout(3840, 2160);
    expect(large.fontSize).toBeGreaterThan(small.fontSize);
    expect(large.x).toBeLessThan(3840);
    expect(large.y).toBeLessThan(2160);
  });

  it('makes safe file names', () => {
    expect(renderFileName(['Smith: kitchen', '', '4K'], 'jpeg')).toBe('Smith kitchen – 4K.jpg');
    expect(renderFileName([], 'png')).toBe('render.png');
  });

  it('formats durations', () => {
    expect(formatDuration(42.4)).toBe('42 s');
    expect(formatDuration(65)).toBe('1 min 05 s');
  });
});

const view = (name: string): Omit<CameraView, 'id'> => ({
  name,
  mode: 'orbit',
  position: [5, 4, 5],
  target: [0, 1, 0],
  fovDeg: 50,
});
const store = () => useEditorStore.getState();

describe('views in the editor store', () => {
  beforeEach(() => store().load('import-1'));

  it('saves, renames and deletes views, each as an undo step', () => {
    const id = store().addView(view('View 1'))!;
    expect(store().views).toHaveLength(1);
    store().renameView(id, '  Island  ');
    expect(store().views[0]!.name).toBe('Island');
    store().removeView(id);
    expect(store().views).toHaveLength(0);
    store().undo();
    expect(store().views[0]!.name).toBe('Island');
    store().undo();
    expect(store().views[0]!.name).toBe('View 1');
    expect(store().revision).toBeGreaterThan(0);
  });

  it('ignores an empty name', () => {
    const id = store().addView(view('View 1'))!;
    const revision = store().revision;
    store().renameView(id, '   ');
    expect(store().views[0]!.name).toBe('View 1');
    expect(store().revision).toBe(revision);
  });

  it('hands a camera request to the controls once', () => {
    const id = store().addView(view('View 1'))!;
    const saved = store().views.find((item) => item.id === id)!;
    store().requestView(saved);
    const token = store().cameraRequest!.token;
    store().consumeCameraRequest(token + 1); // an older request: kept
    expect(store().cameraRequest).not.toBeNull();
    store().consumeCameraRequest(token);
    expect(store().cameraRequest).toBeNull();
  });

  it('clears selection and placing when rendering starts', () => {
    store().select(['door']);
    store().startPlacing({ kind: 'object', modelId: '33333333-3333-4333-8333-333333333333' });
    store().setRendering(true);
    expect(store().rendering).toBe(true);
    expect(store().selected).toEqual([]);
    expect(store().placing).toBeNull();
    store().setRendering(false);
    expect(store().rendering).toBe(false);
  });

  it('loads saved views with a version', () => {
    store().load('import-2', { views: [{ ...view('Saved'), id: 'v1' }] });
    expect(store().views[0]!.name).toBe('Saved');
  });
});
