import { useEffect, useRef, useState } from 'react';
import {
  RENDER_QUALITY,
  RENDER_SHAPES,
  RENDER_SIZES,
  renderDimensions,
  renderQualitySchema,
  renderShapeSchema,
  renderSizeSchema,
  upscaleTarget,
  type CameraView,
  type RenderSettings,
} from '@dreamstudio/shared';
import { loadCompanyLogo, useCompany } from '../../api/company';
import { useSaveRender } from '../../api/renders';
import { readCamera, readScene } from '../editor/cameraBridge';
import { useEditorStore } from '../editor/editorStore';
import {
  checkPhotorealSupport,
  makeCamera,
  MIN_FINISH_SAMPLES,
  PhotorealEngine,
  type RenderProgress,
} from './photoreal';
import { Choice, nextFrames, Row, viewState } from './controls';
import { loadRenderForm, saveRenderForm, type RenderForm } from './renderForm';
import {
  canvasToBlob,
  drawWatermark,
  formatDuration,
  makeThumbnail,
  renderFileName,
  copyCanvas,
  logoLayer,
  type WatermarkMark,
} from './renderOutput';
import { UpscaleOffer } from './UpscaleOffer';

/** The graphics chip gets ready this long after the window opens (the window draws first). */
const WARM_UP_DELAY_MS = 300;

type Phase = 'settings' | 'rendering' | 'done' | 'error';

interface RenderResult {
  url: string;
  fileName: string;
  seconds: number;
  denoiseFailed: boolean;
  /** How much auto brightness raised the exposure (1 = not at all). */
  boost: number;
  settings: RenderSettings;
  file: Blob;
  thumbnail: Blob;
  /** HD / 2K only: the image before the logo, and the logo, for a sharp 4K AI copy. */
  clean: { image: HTMLCanvasElement; mark: WatermarkMark | null } | null;
}

interface RenderDialogProps {
  projectId: string;
  projectName: string;
  importId: string;
  companyName: string;
  /** Moves the editor to a saved view (camera mode, ceiling) before rendering it. */
  onGoToView: (view: CameraView) => void;
  onClose: () => void;
}

/** Photoreal image: choose view, size and quality; render in the browser; download and keep it. */
export function RenderDialog({
  projectId,
  projectName,
  importId,
  companyName,
  onGoToView,
  onClose,
}: RenderDialogProps) {
  const views = useEditorStore((state) => state.views);
  const setRendering = useEditorStore((state) => state.setRendering);
  const saveRender = useSaveRender(projectId);
  const company = useCompany();
  const [form, setForm] = useState<RenderForm>(loadRenderForm);
  const [support, setSupport] = useState<string | null | undefined>(undefined);
  const [phase, setPhase] = useState<Phase>('settings');
  const [progress, setProgress] = useState<RenderProgress | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RenderResult | null>(null);
  const [now, setNow] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<PhotorealEngine | null>(null);
  /** The window's one engine while it is being made (shared by the warm-up and the images). */
  const creatingRef = useRef<Promise<PhotorealEngine> | null>(null);
  const openRef = useRef(true);
  /** Getting the graphics chip ready (null = not started). */
  const warmUpRef = useRef<Promise<void> | null>(null);
  const warmUpTimer = useRef<number | undefined>(undefined);
  const warmedUp = useRef(false);
  /** Counts renders: a cancelled one stops at its next step. */
  const runRef = useRef(0);
  const startedAt = useRef(0);
  const baseExposure = useRef(1);

  const selectedView = views.find((view) => view.id === form.viewId) ?? null;
  const { width, height } = renderDimensions(form.size, form.shape);
  const samples = RENDER_QUALITY[form.quality].samples;

  const set = <K extends keyof RenderForm>(key: K, value: RenderForm[K]) =>
    setForm((current) => {
      const next = { ...current, [key]: value };
      saveRenderForm(next);
      return next;
    });

  useEffect(() => {
    let active = true;
    void checkPhotorealSupport().then((message) => active && setSupport(message));
    return () => {
      active = false;
    };
  }, []);

  /** The window's one engine: made once, shared by the warm-up and every image. */
  const getEngine = (canvas: HTMLCanvasElement): Promise<PhotorealEngine> => {
    creatingRef.current ??= PhotorealEngine.create(canvas).then(
      (engine) => {
        if (!openRef.current) {
          engine.dispose();
          throw new Error('The window was closed.');
        }
        engineRef.current = engine;
        return engine;
      },
      (error: unknown) => {
        creatingRef.current = null; // the next image tries again (and shows the error)
        throw error;
      },
    );
    return creatingRef.current;
  };

  // Gets the graphics chip ready while the designer chooses settings (programs compile in the
  // background), so the first image starts seconds sooner. Started after a moment: the window
  // draws first, and React's development double mount never starts it twice.
  useEffect(() => {
    let active = true;
    warmUpTimer.current = window.setTimeout(() => {
      warmUpRef.current = (async () => {
        if ((await checkPhotorealSupport()) !== null || !active) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const engine = await getEngine(canvas);
        if (active) await engine.warmUp();
      })()
        .catch(() => {
          // only makes the first image start sooner; rendering still works without it
        })
        .finally(() => {
          warmedUp.current = true;
        });
    }, WARM_UP_DELAY_MS);
    return () => {
      active = false;
      window.clearTimeout(warmUpTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const warmUpRunning = () => warmUpRef.current !== null && !warmedUp.current;

  // Closing the window frees the graphics memory and resumes the live view.
  useEffect(() => {
    openRef.current = true;
    return () => {
      openRef.current = false;
      engineRef.current?.dispose(); // also ends a warm-up still running
      engineRef.current = null;
      creatingRef.current = null;
      useEditorStore.getState().setRendering(false);
    };
  }, []);

  useEffect(
    () => () => {
      if (result) URL.revokeObjectURL(result.url);
    },
    [result],
  );

  useEffect(() => {
    if (phase !== 'rendering') return;
    const timer = setInterval(() => setNow(performance.now()), 500);
    return () => clearInterval(timer);
  }, [phase]);

  const cancel = () => {
    runRef.current++;
    // A warm-up still running just finishes in the background (the next image waits for it).
    if (!warmUpRunning()) engineRef.current?.stop();
    setRendering(false);
    setPhase('settings');
  };

  /** "Use it now": noise removal and saving start with the samples so far. */
  const finishNow = () => {
    if (engineRef.current?.finishNow()) setFinishing(true);
  };

  const close = () => {
    if (phase === 'rendering') cancel();
    onClose();
  };

  // While open, keys belong to this window (no undo / delete in the editor behind it).
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      event.stopPropagation();
      if (event.key === 'Escape') closeRef.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const save = (current: RenderResult) =>
    saveRender.mutate({
      importId,
      settings: current.settings,
      file: current.file,
      thumbnail: current.thumbnail,
    });

  const finish = async (
    image: HTMLCanvasElement,
    denoiseFailed: boolean,
    exposure: number,
    samplesUsed: number,
  ) => {
    setRendering(false);
    try {
      const seconds = (performance.now() - startedAt.current) / 1000;
      const clean = upscaleTarget(width, height) ? copyCanvas(image) : null;
      let mark: WatermarkMark | null = null;
      if (form.watermark) {
        const logo = company.data ? await loadCompanyLogo(company.data) : null;
        mark = { text: company.data?.name ?? companyName, logo };
        drawWatermark(image, mark);
      }
      const file = await canvasToBlob(image, form.format);
      const thumbnail = await makeThumbnail(image);
      const settings: RenderSettings = {
        size: form.size,
        shape: form.shape,
        quality: form.quality,
        format: form.format,
        width,
        height,
        samples: Math.max(1, Math.min(samples, Math.round(samplesUsed))),
        denoise: form.denoise,
        watermark: form.watermark,
        roomLight: form.roomLight,
        autoExposure: form.autoExposure,
        exposure: Math.round(exposure * 1000) / 1000,
        viewName: selectedView?.name ?? null,
        seconds: Math.round(seconds),
      };
      const next: RenderResult = {
        url: URL.createObjectURL(file),
        fileName: renderFileName(
          [projectName, selectedView?.name ?? '', RENDER_SIZES[form.size].label],
          form.format,
        ),
        seconds,
        denoiseFailed,
        boost: exposure / Math.max(baseExposure.current, 1e-6),
        settings,
        file,
        thumbnail,
        clean: clean ? { image: clean, mark } : null,
      };
      setResult(next);
      setPhase('done');
      save(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the image.');
      setPhase('error');
    }
  };

  const start = async () => {
    const run = ++runRef.current;
    /** Cancelled (or closed) meanwhile: stop here. */
    const stale = () => run !== runRef.current;
    // Not started yet (clicked right after opening): this image gets the chip ready itself.
    window.clearTimeout(warmUpTimer.current);
    setError(null);
    setFinishing(false);
    saveRender.reset();
    try {
      if (selectedView) onGoToView(selectedView);
      const camera = selectedView ? viewState(selectedView) : readCamera();
      if (!camera) throw new Error('The 3D view is not ready yet.');
      setPhase('rendering');
      setProgress({ stage: 'preparing', progress: null, samples: 0, samplesPerSecond: 0 });
      startedAt.current = performance.now();
      setNow(startedAt.current);
      await nextFrames(3); // camera mode and ceiling of the chosen view
      if (stale()) return;
      setRendering(true);
      await nextFrames(3); // light helpers hidden, selection colours removed
      if (stale()) return;

      const canvas = canvasRef.current;
      const access = readScene();
      if (!canvas || !access) throw new Error('The 3D view is not ready yet.');
      // Still getting the graphics chip ready: wait for it (the programs are then ready).
      if (warmUpRunning()) {
        setProgress({ stage: 'compiling', progress: null, samples: 0, samplesPerSecond: 0 });
        await warmUpRef.current;
        if (stale()) return;
      }
      const engine = await getEngine(canvas);
      if (stale()) return;
      engine.setScene(access.scene, access.gl, makeCamera(camera, width / height), {
        roomLight: form.roomLight,
      });
      baseExposure.current = useEditorStore.getState().lighting.exposure;
      engine.start(
        {
          width,
          height,
          samples,
          denoise: form.denoise,
          camera,
          exposure: baseExposure.current,
          autoExposure: form.autoExposure,
          matchColours: form.matchColours,
        },
        {
          onProgress: setProgress,
          onComplete: (image, denoiseFailed, exposure, _whiteBalance, samplesUsed) =>
            void finish(image, denoiseFailed, exposure, samplesUsed),
        },
      );
    } catch (err) {
      if (stale()) return;
      if (!warmUpRunning()) engineRef.current?.stop();
      setRendering(false);
      setError(err instanceof Error ? err.message : 'The image could not be rendered.');
      setPhase('error');
    }
  };

  const elapsed = phase === 'rendering' ? (now - startedAt.current) / 1000 : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-pop">
        <div className="flex items-center justify-between border-b border-neutral-200 px-4 py-3">
          <h2 className="text-sm font-semibold text-neutral-900">Photoreal image</h2>
          <button
            type="button"
            onClick={close}
            title="Close (Esc)"
            className="rounded px-1.5 text-lg leading-none text-neutral-400 hover:text-neutral-900"
          >
            ×
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {phase === 'settings' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Row label="View">
                <select
                  value={selectedView ? selectedView.id : 'current'}
                  onChange={(event) => set('viewId', event.target.value)}
                  className="h-9 w-full rounded-lg border border-neutral-300 bg-white px-2.5 text-sm shadow-sm focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent-soft"
                >
                  <option value="current">Current view</option>
                  {views.map((view) => (
                    <option key={view.id} value={view.id}>
                      {view.name}
                      {view.mode === 'walk' ? ' (walk)' : ''}
                    </option>
                  ))}
                </select>
              </Row>
              <Row label="Size">
                <Choice
                  value={form.size}
                  onChange={(value) => set('size', value)}
                  options={renderSizeSchema.options.map((value) => ({
                    value,
                    label: RENDER_SIZES[value].label,
                  }))}
                />
              </Row>
              <Row label="Shape">
                <Choice
                  value={form.shape}
                  onChange={(value) => set('shape', value)}
                  options={renderShapeSchema.options.map((value) => ({
                    value,
                    label: RENDER_SHAPES[value].label,
                  }))}
                />
              </Row>
              <Row label="Quality">
                <Choice
                  value={form.quality}
                  onChange={(value) => set('quality', value)}
                  options={renderQualitySchema.options.map((value) => ({
                    value,
                    label: RENDER_QUALITY[value].label,
                  }))}
                />
              </Row>
              <Row label="File type">
                <Choice
                  value={form.format}
                  onChange={(value) => set('format', value)}
                  options={[
                    { value: 'jpeg', label: 'JPEG (smaller)' },
                    { value: 'png', label: 'PNG (lossless)' },
                  ]}
                />
              </Row>
              <div className="space-y-2 pt-5">
                <label className="flex items-center gap-2 text-xs text-neutral-700">
                  <input
                    type="checkbox"
                    checked={form.denoise}
                    onChange={(event) => set('denoise', event.target.checked)}
                  />
                  Remove noise (recommended)
                </label>
                <label className="flex items-center gap-2 text-xs text-neutral-700">
                  <input
                    type="checkbox"
                    checked={form.roomLight}
                    onChange={(event) => set('roomLight', event.target.checked)}
                  />
                  Room light — soft light from the ceiling, like the live view
                </label>
                <label className="flex items-center gap-2 text-xs text-neutral-700">
                  <input
                    type="checkbox"
                    checked={form.autoExposure}
                    onChange={(event) => set('autoExposure', event.target.checked)}
                  />
                  Auto brightness — lighter or darker until it matches the live view
                </label>
                <label className="flex items-center gap-2 text-xs text-neutral-700">
                  <input
                    type="checkbox"
                    checked={form.matchColours}
                    onChange={(event) => set('matchColours', event.target.checked)}
                  />
                  Colours like the live view — white balance against warm light bouncing around
                </label>
                <label className="flex items-center gap-2 text-xs text-neutral-700">
                  <input
                    type="checkbox"
                    checked={form.watermark}
                    onChange={(event) => set('watermark', event.target.checked)}
                  />
                  Company logo in the corner ({company.data?.hasLogo ? 'logo' : companyName})
                </label>
              </div>
              <div className="space-y-3 sm:col-span-2">
                <p className="text-xs text-neutral-500">
                  {width} × {height} px · {samples} samples per pixel. Rendering runs on this
                  computer's graphics chip. Fast suits showing customers; Standard takes about twice
                  as long, High about eight times. 2K takes about twice as long as HD, 4K four
                  times. While it renders, <strong>Use it now</strong> finishes early.
                </p>
                {support === undefined && (
                  <p className="text-xs text-neutral-500">Checking the graphics chip…</p>
                )}
                {support && <p className="text-xs text-red-600">{support}</p>}
                <button
                  type="button"
                  disabled={support !== null}
                  onClick={() => void start()}
                  className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-fg shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Render image
                </button>
              </div>
            </div>
          )}

          {/* The engine draws into this canvas; it stays mounted for the next image. */}
          <canvas
            ref={canvasRef}
            className={`mx-auto block h-auto max-h-[62vh] w-full rounded-lg bg-black object-contain ${
              phase === 'rendering' ? '' : 'hidden'
            }`}
          />

          {phase === 'rendering' && progress && (
            <RenderProgressBar
              progress={progress}
              samples={samples}
              elapsed={elapsed}
              finishing={finishing}
              onFinishNow={finishNow}
              onCancel={cancel}
            />
          )}

          {phase === 'done' && result && (
            <div className="space-y-3">
              <img
                src={result.url}
                alt="Rendered view"
                className="mx-auto block max-h-[62vh] w-full object-contain"
              />
              <p className="text-xs text-neutral-600">
                Finished in {formatDuration(result.seconds)} · {result.settings.width} ×{' '}
                {result.settings.height} px
                {result.boost > 1.05 && ` · brightened ×${result.boost.toFixed(1)}`}
                {result.boost < 0.95 && ` · darkened ×${(1 / result.boost).toFixed(1)}`}.{' '}
                {saveRender.isPending && 'Saving to the project…'}
                {saveRender.isSuccess && 'Saved to the project’s renders.'}
              </p>
              {result.denoiseFailed && (
                <p className="text-xs text-amber-700">
                  Noise removal did not work on this computer, so the image is shown without it.
                </p>
              )}
              {saveRender.isError && (
                <p className="text-xs text-red-600">
                  Could not save it to the project: {saveRender.error.message}{' '}
                  <button type="button" className="underline" onClick={() => save(result)}>
                    Try again
                  </button>
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <a
                  href={result.url}
                  download={result.fileName}
                  className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-fg shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Download {RENDER_SIZES[result.settings.size].label}
                </a>
                {saveRender.data && (
                  <UpscaleOffer
                    projectId={projectId}
                    render={saveRender.data}
                    cleanCopy={result.clean ? () => cleanCopy(result.clean!) : undefined}
                  />
                )}
                <button
                  type="button"
                  onClick={() => setPhase('settings')}
                  className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-800 shadow-sm transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  New image
                </button>
                <button
                  type="button"
                  onClick={close}
                  className="inline-flex h-9 items-center rounded-lg px-4 text-sm font-medium text-neutral-600 transition hover:bg-neutral-100 hover:text-neutral-900"
                >
                  Close
                </button>
              </div>
            </div>
          )}

          {phase === 'error' && (
            <div className="space-y-3">
              <p className="text-sm text-red-600">{error}</p>
              <button
                type="button"
                onClick={() => setPhase('settings')}
                className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-800 shadow-sm transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Back
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * For the 4K AI copy: the image without the logo (lossless) and the logo layer at 4K, so the AI
 * never enlarges the logo or JPEG blocks.
 */
async function cleanCopy({
  image,
  mark,
}: NonNullable<RenderResult['clean']>): Promise<{ source: Blob; overlay: Blob | null }> {
  const target = upscaleTarget(image.width, image.height);
  const source = await canvasToBlob(image, 'png');
  const overlay = mark && target ? await logoLayer(target.width, target.height, mark) : null;
  return { source, overlay };
}

const STAGE_LABELS: Record<RenderProgress['stage'], string> = {
  preparing: 'Preparing the scene…',
  building: 'Preparing the scene…',
  compiling: 'Getting the graphics chip ready…',
  rendering: 'Rendering',
  denoising: 'Removing noise…',
};

function RenderProgressBar({
  progress,
  samples,
  elapsed,
  finishing,
  onFinishNow,
  onCancel,
}: {
  progress: RenderProgress;
  samples: number;
  elapsed: number;
  /** "Use it now" was pressed: noise removal follows within a moment. */
  finishing: boolean;
  onFinishNow: () => void;
  onCancel: () => void;
}) {
  const canFinish = progress.stage === 'rendering' && progress.samples >= MIN_FINISH_SAMPLES;
  const done = Math.min(progress.samples, samples);
  const fraction =
    progress.stage === 'rendering'
      ? (done / samples) * 0.9
      : progress.stage === 'denoising'
        ? 0.9 + 0.1 * (progress.progress ?? 0)
        : 0;
  const remaining =
    progress.stage === 'rendering' && progress.samplesPerSecond > 0
      ? (samples - done) / progress.samplesPerSecond
      : null;
  return (
    <div className="mt-3 space-y-2">
      <div className="h-2 overflow-hidden rounded-full bg-neutral-200">
        <div
          className="h-full rounded-full bg-accent transition-[width]"
          style={{ width: `${Math.round(fraction * 100)}%` }}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600">
        <span>
          {STAGE_LABELS[progress.stage]}
          {progress.stage === 'rendering' &&
            ` — ${Math.floor(done)} of ${samples} samples${
              remaining !== null ? ` · about ${formatDuration(remaining)} left` : ''
            }`}
          {' · '}
          {formatDuration(elapsed)}
        </span>
        <span className="flex items-center gap-3">
          {progress.stage === 'rendering' && (
            <button
              type="button"
              onClick={onFinishNow}
              disabled={!canFinish || finishing}
              title={
                canFinish
                  ? 'Stop here: remove the noise and save the image. More samples give cleaner shadows.'
                  : `Possible after ${MIN_FINISH_SAMPLES} samples`
              }
              className="inline-flex h-7 items-center rounded-md bg-accent px-3 font-medium text-accent-fg shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {finishing ? 'Finishing…' : 'Use it now'}
            </button>
          )}
          <button type="button" onClick={onCancel} className="font-medium underline">
            Cancel
          </button>
        </span>
      </div>
    </div>
  );
}
