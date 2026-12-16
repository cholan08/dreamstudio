import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_SECONDS_PER_MOVE,
  RENDER_SHAPES,
  RENDER_SIZES,
  renderDimensions,
  renderShapeSchema,
  renderSizeSchema,
  VIDEO_FPS,
  type CameraView,
  type RenderShape,
  type RenderSize,
  type VideoSettings,
} from '@dreamstudio/shared';
import { loadCompanyLogo, useCompany } from '../../api/company';
import { useSaveVideo } from '../../api/renders';
import { readScene } from '../editor/cameraBridge';
import { useEditorStore } from '../editor/editorStore';
import { Choice, nextFrames, Row } from '../render/controls';
import { formatDuration, makeThumbnail, renderFileName } from '../render/renderOutput';
import { createCameraPath, pathSeconds, videoTimeline, INTRO_SECONDS } from './cameraPath';
import { checkPhotorealSupport, type RenderProgress } from '../render/photoreal';
import {
  PhotorealRoomRenderer,
  VIDEO_FRAME_SAMPLES,
  type VideoFrameQuality,
} from './photorealRoom';
import {
  QuickRoomRenderer,
  VideoCancelled,
  VideoComposer,
  type RoomRenderer,
  type VideoProgress,
} from './videoEngine';

interface FormState {
  viewIds: string[];
  secondsPerMove: number;
  size: RenderSize;
  shape: RenderShape;
  intro: boolean;
  outro: boolean;
  watermark: boolean;
  /** Quick = live-view look; photoreal = path traced frames (slow). */
  look: 'quick' | 'photoreal';
  frameQuality: VideoFrameQuality;
  denoise: boolean;
  roomLight: boolean;
  autoExposure: boolean;
  matchColours: boolean;
}

const storageKey = (importId: string) => `dreamstudio.video.${importId}`;

/** Last settings for this version (this browser only); views that no longer exist are dropped. */
function loadForm(importId: string, views: CameraView[]): FormState {
  const fallback: FormState = {
    viewIds: views.map((view) => view.id),
    secondsPerMove: DEFAULT_SECONDS_PER_MOVE,
    size: 'hd',
    shape: 'wide',
    intro: true,
    outro: true,
    watermark: true,
    look: 'quick',
    frameQuality: 'standard',
    denoise: true,
    roomLight: true,
    autoExposure: true,
    matchColours: true,
  };
  const flag = (value: unknown, fallbackValue: boolean) =>
    typeof value === 'boolean' ? value : fallbackValue;
  try {
    const saved = JSON.parse(
      localStorage.getItem(storageKey(importId)) ?? 'null',
    ) as Partial<FormState>;
    if (!saved) return fallback;
    const ids = new Set(views.map((view) => view.id));
    const viewIds = (Array.isArray(saved.viewIds) ? saved.viewIds : []).filter((id) => ids.has(id));
    return {
      viewIds: viewIds.length >= 2 ? viewIds : fallback.viewIds,
      secondsPerMove:
        typeof saved.secondsPerMove === 'number' ? saved.secondsPerMove : fallback.secondsPerMove,
      size: renderSizeSchema.catch(fallback.size).parse(saved.size),
      shape: renderShapeSchema.catch(fallback.shape).parse(saved.shape),
      intro: typeof saved.intro === 'boolean' ? saved.intro : fallback.intro,
      outro: typeof saved.outro === 'boolean' ? saved.outro : fallback.outro,
      watermark: typeof saved.watermark === 'boolean' ? saved.watermark : fallback.watermark,
      look: saved.look === 'photoreal' ? 'photoreal' : 'quick',
      frameQuality:
        saved.frameQuality && saved.frameQuality in VIDEO_FRAME_SAMPLES
          ? saved.frameQuality
          : fallback.frameQuality,
      denoise: flag(saved.denoise, fallback.denoise),
      roomLight: flag(saved.roomLight, fallback.roomLight),
      autoExposure: flag(saved.autoExposure, fallback.autoExposure),
      matchColours: flag(saved.matchColours, fallback.matchColours),
    };
  } catch {
    return fallback;
  }
}

type Phase = 'settings' | 'preview' | 'rendering' | 'done' | 'error';

interface VideoResult {
  url: string;
  fileName: string;
  seconds: number;
  settings: VideoSettings;
  file: Blob;
  thumbnail: Blob;
}

interface VideoDialogProps {
  projectId: string;
  projectName: string;
  importId: string;
  companyName: string;
  /** Moves the editor to a saved view (camera mode, ceiling) before recording. */
  onGoToView: (view: CameraView) => void;
  onClose: () => void;
}

/** Walkthrough video: the camera glides through saved views; branded intro and outro. */
export function VideoDialog({
  projectId,
  projectName,
  importId,
  companyName,
  onGoToView,
  onClose,
}: VideoDialogProps) {
  const views = useEditorStore((state) => state.views);
  const setRendering = useEditorStore((state) => state.setRendering);
  const company = useCompany();
  const saveVideo = useSaveVideo(projectId);
  const [form, setForm] = useState<FormState>(() => loadForm(importId, views));
  const [phase, setPhase] = useState<Phase>('settings');
  const [progress, setProgress] = useState<VideoProgress | null>(null);
  const [previewTime, setPreviewTime] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<VideoResult | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const composerRef = useRef<VideoComposer | null>(null);
  /** Goes up on every start / release, so a late renderer from an old run is thrown away. */
  const runRef = useRef(0);
  const roomRef = useRef<RoomRenderer | null>(null);
  const [stage, setStage] = useState<string | null>(null);
  const [support, setSupport] = useState<string | null | undefined>(undefined);
  const startedAt = useRef(0);
  /** When the first frame was recorded (time left is measured from the frames only). */
  const framesStartedAt = useRef(0);
  const [now, setNow] = useState(0);

  const pathViews = form.viewIds
    .map((id) => views.find((view) => view.id === id))
    .filter((view): view is CameraView => Boolean(view));
  const unused = views.filter((view) => !form.viewIds.includes(view.id));
  const { width, height } = renderDimensions(form.size, form.shape);
  const path = pathSeconds(pathViews.length, form.secondsPerMove);
  const total = videoTimeline(path, form.intro, form.outro).total;
  const photoreal = form.look === 'photoreal';
  const canMake = pathViews.length >= 2 && (!photoreal || support === null);

  const update = (patch: Partial<FormState>) =>
    setForm((current) => {
      const next = { ...current, ...patch };
      try {
        localStorage.setItem(storageKey(importId), JSON.stringify(next));
      } catch {
        // settings are just not remembered
      }
      return next;
    });

  const move = (index: number, delta: -1 | 1) => {
    const ids = [...form.viewIds];
    const [id] = ids.splice(index, 1);
    if (id) ids.splice(index + delta, 0, id);
    update({ viewIds: ids });
  };

  // Photoreal frames need WebGPU; check once when that look is chosen.
  useEffect(() => {
    if (!photoreal || support !== undefined) return;
    let active = true;
    void checkPhotorealSupport().then((message) => active && setSupport(message));
    return () => {
      active = false;
    };
  }, [photoreal, support]);

  /** Stops whatever runs, frees the video renderer, resumes the live view. */
  const release = () => {
    runRef.current++;
    composerRef.current?.cancel();
    composerRef.current = null;
    roomRef.current?.dispose();
    roomRef.current = null;
    setRendering(false);
  };
  const releaseRef = useRef(release);
  releaseRef.current = release;
  useEffect(() => () => releaseRef.current(), []);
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

  const close = () => {
    release();
    onClose();
  };
  const closeRef = useRef(close);
  closeRef.current = close;
  // While open, keys belong to this window (no walking or undo in the editor behind it).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      event.stopPropagation();
      if (event.key === 'Escape') closeRef.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  /** Prepares the scene and a renderer for the chosen views. */
  const prepare = async (look: 'quick' | 'photoreal'): Promise<VideoComposer> => {
    release();
    const run = runRef.current;
    const first = pathViews[0];
    const canvas = canvasRef.current;
    if (!first || !canvas) throw new Error('Choose at least two views.');
    onGoToView(first); // camera mode and ceiling of the first view
    await nextFrames(3);
    setRendering(true);
    await nextFrames(3);
    const access = readScene();
    if (!access) throw new Error('The 3D view is not ready yet.');
    const settings = company.data;
    const logo = settings ? await loadCompanyLogo(settings) : null;
    const cameraPath = createCameraPath(pathViews, form.secondsPerMove);
    const exposure = useEditorStore.getState().lighting.exposure;
    let room: RoomRenderer;
    if (look === 'photoreal') {
      setStage('Getting the graphics chip ready (can take up to a minute)…');
      room = await PhotorealRoomRenderer.create(
        access.scene,
        access.gl,
        cameraPath(path / 2), // brightness test from the middle of the walk
        {
          width,
          height,
          quality: form.frameQuality,
          denoise: form.denoise,
          roomLight: form.roomLight,
          autoExposure: form.autoExposure,
          matchColours: form.matchColours,
          exposure,
        },
        (progress: RenderProgress) =>
          setStage(
            progress.stage === 'compiling'
              ? 'Getting the graphics chip ready (can take up to a minute)…'
              : 'Setting the brightness…',
          ),
      );
    } else {
      room = new QuickRoomRenderer(access.scene, width, height, exposure);
    }
    if (run !== runRef.current) {
      room.dispose();
      throw new VideoCancelled();
    }
    roomRef.current = room;
    setStage(null);
    const composer = new VideoComposer(
      canvas,
      {
        width,
        height,
        fps: VIDEO_FPS,
        path: cameraPath,
        pathSeconds: path,
        intro: form.intro,
        outro: form.outro,
        watermark: form.watermark,
        branding: {
          name: settings?.name ?? companyName,
          brandColor: settings?.brandColor ?? '#1f2937',
          introText: settings?.introText ?? '',
          outroText: settings?.outroText ?? '',
          logo,
        },
        projectName,
      },
      room,
    );
    composerRef.current = composer;
    return composer;
  };

  const fail = (err: unknown) => {
    release();
    if (err instanceof VideoCancelled) {
      setPhase('settings');
      return;
    }
    setError(err instanceof Error ? err.message : 'The video could not be made.');
    setPhase('error');
  };

  const preview = async () => {
    setError(null);
    try {
      setPhase('preview');
      setPreviewTime(0);
      // The preview always uses the quick look: it shows the movement, not the light.
      const composer = await prepare('quick');
      composer.preview(setPreviewTime, () => {
        release();
        setPhase('settings');
      });
    } catch (err) {
      fail(err);
    }
  };

  const make = async () => {
    setError(null);
    saveVideo.reset();
    try {
      setPhase('rendering');
      setProgress(null);
      startedAt.current = performance.now();
      setNow(startedAt.current);
      const composer = await prepare(form.look);
      const file = await composer.encode((next) => {
        if (next.frame === 1) framesStartedAt.current = performance.now();
        setProgress(next);
      });
      // Preview picture: the middle of the walk.
      await composer.drawFrame((form.intro ? INTRO_SECONDS : 0) + path / 2);
      const thumbnail = await makeThumbnail(composer.canvas);
      const room = roomRef.current;
      const frameExposure = room instanceof PhotorealRoomRenderer ? room.frameExposure : undefined;
      const seconds = (performance.now() - startedAt.current) / 1000;
      release();
      const settings: VideoSettings = {
        kind: 'video',
        quality: form.look,
        size: form.size,
        shape: form.shape,
        width,
        height,
        fps: VIDEO_FPS,
        viewNames: pathViews.map((view) => view.name),
        secondsPerMove: form.secondsPerMove,
        intro: form.intro,
        outro: form.outro,
        watermark: form.watermark,
        ...(form.look === 'photoreal'
          ? {
              frameSamples: VIDEO_FRAME_SAMPLES[form.frameQuality],
              denoise: form.denoise,
              roomLight: form.roomLight,
              autoExposure: form.autoExposure,
              exposure: frameExposure,
            }
          : {}),
        durationSeconds: Math.round(total * 10) / 10,
        seconds: Math.round(seconds),
      };
      const next: VideoResult = {
        url: URL.createObjectURL(file),
        fileName: renderFileName(
          [projectName, 'walkthrough', RENDER_SIZES[form.size].label],
          'mp4',
        ),
        seconds,
        settings,
        file,
        thumbnail,
      };
      setResult(next);
      setPhase('done');
      saveVideo.mutate({ importId, settings, file, thumbnail });
    } catch (err) {
      fail(err);
    }
  };

  const cancel = () => {
    composerRef.current?.cancel();
    if (phase === 'preview') {
      release();
      setPhase('settings');
    }
  };

  const fraction = progress ? progress.frame / progress.frames : 0;
  const remaining =
    progress && progress.frame > 2
      ? ((now - framesStartedAt.current) / 1000 / (progress.frame - 1)) *
        (progress.frames - progress.frame)
      : null;
  const busy = phase === 'preview' || phase === 'rendering';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-pop">
        <div className="flex items-center justify-between border-b border-neutral-200 px-4 py-3">
          <h2 className="text-sm font-semibold text-neutral-900">Walkthrough video</h2>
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
              <Row label="Camera path (in order)">
                {views.length < 2 ? (
                  <p className="text-xs text-red-600">
                    Save at least two views first (toolbar → Views → Save current view). The camera
                    glides from one to the next.
                  </p>
                ) : (
                  <div className="space-y-1">
                    <ol className="space-y-0.5">
                      {pathViews.map((view, index) => (
                        <li key={view.id} className="flex items-center gap-1 text-xs">
                          <span className="w-5 text-right text-neutral-400">{index + 1}.</span>
                          <span className="min-w-0 flex-1 truncate">
                            {view.name}
                            {view.mode === 'walk' && (
                              <span className="text-neutral-400"> · walk</span>
                            )}
                          </span>
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => move(index, -1)}
                            className="rounded px-1 text-neutral-500 hover:text-neutral-900 disabled:text-neutral-200"
                            title="Earlier"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            disabled={index === pathViews.length - 1}
                            onClick={() => move(index, 1)}
                            className="rounded px-1 text-neutral-500 hover:text-neutral-900 disabled:text-neutral-200"
                            title="Later"
                          >
                            ↓
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              update({ viewIds: form.viewIds.filter((id) => id !== view.id) })
                            }
                            className="rounded px-1 text-neutral-400 hover:text-red-600"
                            title="Leave out"
                          >
                            ×
                          </button>
                        </li>
                      ))}
                    </ol>
                    {unused.length > 0 && (
                      <select
                        value=""
                        onChange={(event) =>
                          event.target.value &&
                          update({ viewIds: [...form.viewIds, event.target.value] })
                        }
                        className="h-8 w-full rounded-lg border border-neutral-300 bg-white px-2 text-xs shadow-sm focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent-soft"
                      >
                        <option value="">Add a view…</option>
                        {unused.map((view) => (
                          <option key={view.id} value={view.id}>
                            {view.name}
                          </option>
                        ))}
                      </select>
                    )}
                    {pathViews.length > 0 &&
                      pathViews.some((view) => view.mode !== pathViews[0]!.mode) && (
                        <p className="text-xs text-amber-700">
                          The video uses the ceiling setting of the first view ({pathViews[0]!.mode}
                          ).
                        </p>
                      )}
                  </div>
                )}
              </Row>

              <div className="space-y-4">
                <Row label={`Seconds per move: ${form.secondsPerMove}`}>
                  <input
                    type="range"
                    min={1}
                    max={15}
                    step={0.5}
                    value={form.secondsPerMove}
                    onChange={(event) => update({ secondsPerMove: Number(event.target.value) })}
                    className="w-full"
                  />
                </Row>
                <Row label="Size">
                  <Choice
                    value={form.size}
                    onChange={(size) => update({ size })}
                    options={renderSizeSchema.options.map((value) => ({
                      value,
                      label: RENDER_SIZES[value].label,
                    }))}
                  />
                </Row>
                <Row label="Shape">
                  <Choice
                    value={form.shape}
                    onChange={(shape) => update({ shape })}
                    options={renderShapeSchema.options.map((value) => ({
                      value,
                      label: RENDER_SHAPES[value].label,
                    }))}
                  />
                </Row>
                <Row label="Look">
                  <Choice
                    value={form.look}
                    onChange={(look) => update({ look })}
                    options={[
                      { value: 'quick', label: 'Quick (live view)' },
                      { value: 'photoreal', label: 'Photoreal (slow)' },
                    ]}
                  />
                </Row>
                {photoreal && (
                  <div className="space-y-2 rounded-md bg-neutral-50 p-2">
                    <Row label="Frame quality">
                      <Choice
                        value={form.frameQuality}
                        onChange={(frameQuality) => update({ frameQuality })}
                        options={(['draft', 'standard', 'high'] as const).map((value) => ({
                          value,
                          label: `${value[0]!.toUpperCase()}${value.slice(1)} (${VIDEO_FRAME_SAMPLES[value]})`,
                        }))}
                      />
                    </Row>
                    {(
                      [
                        ['denoise', 'Remove noise (recommended)'],
                        ['roomLight', 'Room light — soft light from the ceiling'],
                        [
                          'autoExposure',
                          'Auto brightness — like the live view (set once for the whole video)',
                        ],
                        [
                          'matchColours',
                          'Colours like the live view (set once for the whole video)',
                        ],
                      ] as const
                    ).map(([key, text]) => (
                      <label key={key} className="flex items-center gap-2 text-xs text-neutral-700">
                        <input
                          type="checkbox"
                          checked={form[key]}
                          onChange={(event) => update({ [key]: event.target.checked })}
                        />
                        {text}
                      </label>
                    ))}
                    <p className="text-xs text-amber-700">
                      Every frame is path traced: about 1–5 seconds per frame on a good graphics
                      chip, so {Math.round(total * VIDEO_FPS)} frames can take{' '}
                      {formatDuration(total * VIDEO_FPS)}–{formatDuration(total * VIDEO_FPS * 5)}.
                      Keep this window open meanwhile.
                    </p>
                    {support === undefined && (
                      <p className="text-xs text-neutral-500">Checking the graphics chip…</p>
                    )}
                    {support && <p className="text-xs text-red-600">{support}</p>}
                  </div>
                )}
                <div className="space-y-1.5">
                  {(
                    [
                      ['intro', 'Intro with logo and intro line'],
                      ['outro', 'Outro with logo and contact line'],
                      ['watermark', 'Logo in the corner'],
                    ] as const
                  ).map(([key, text]) => (
                    <label key={key} className="flex items-center gap-2 text-xs text-neutral-700">
                      <input
                        type="checkbox"
                        checked={form[key]}
                        onChange={(event) => update({ [key]: event.target.checked })}
                      />
                      {text}
                    </label>
                  ))}
                  <p className="text-xs text-neutral-500">
                    Logo, colour and texts come from the Company page.
                  </p>
                </div>
              </div>

              <div className="space-y-3 sm:col-span-2">
                <p className="text-xs text-neutral-500">
                  {width} × {height} px · {VIDEO_FPS} frames per second · length{' '}
                  {formatDuration(total)}. Made on this computer; the 3D view pauses meanwhile.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!canMake}
                    onClick={() => void make()}
                    className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-fg shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Make video
                  </button>
                  <button
                    type="button"
                    disabled={!canMake}
                    onClick={() => void preview()}
                    className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-800 shadow-sm transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Preview
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Frames are drawn here (preview and recording). */}
          <canvas
            ref={canvasRef}
            className={`mx-auto block h-auto max-h-[62vh] w-full rounded-lg bg-black object-contain ${
              busy ? '' : 'hidden'
            }`}
          />

          {busy && (
            <div className="mt-3 space-y-2">
              {phase === 'rendering' && (
                <div className="h-2 overflow-hidden rounded-full bg-neutral-200">
                  <div
                    className="h-full rounded-full bg-accent"
                    style={{ width: `${Math.round(fraction * 100)}%` }}
                  />
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600">
                <span>
                  {phase === 'preview'
                    ? `Preview · ${formatDuration(previewTime)} of ${formatDuration(total)}`
                    : progress
                      ? `Making the video — frame ${progress.frame} of ${progress.frames}${
                          remaining !== null ? ` · about ${formatDuration(remaining)} left` : ''
                        }`
                      : (stage ?? 'Preparing…')}
                </span>
                <button type="button" onClick={cancel} className="font-medium underline">
                  {phase === 'preview' ? 'Stop' : 'Cancel'}
                </button>
              </div>
            </div>
          )}

          {phase === 'done' && result && (
            <div className="space-y-3">
              <video
                src={result.url}
                controls
                autoPlay
                className="mx-auto block max-h-[62vh] w-full bg-black object-contain"
              />
              <p className="text-xs text-neutral-600">
                Made in {formatDuration(result.seconds)} · {result.settings.width} ×{' '}
                {result.settings.height} px · {formatDuration(result.settings.durationSeconds)}{' '}
                long. {saveVideo.isPending && 'Saving to the project…'}
                {saveVideo.isSuccess && 'Saved to the project.'}
              </p>
              {saveVideo.isError && (
                <p className="text-xs text-red-600">
                  Could not save it to the project: {saveVideo.error.message}{' '}
                  <button
                    type="button"
                    className="underline"
                    onClick={() =>
                      saveVideo.mutate({
                        importId,
                        settings: result.settings,
                        file: result.file,
                        thumbnail: result.thumbnail,
                      })
                    }
                  >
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
                  Download MP4
                </a>
                <button
                  type="button"
                  onClick={() => setPhase('settings')}
                  className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-800 shadow-sm transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  New video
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
