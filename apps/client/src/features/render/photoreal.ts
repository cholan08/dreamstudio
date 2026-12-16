import {
  ACESFilmicToneMapping,
  FloatType,
  PerspectiveCamera,
  WebGLRenderTarget,
  type BufferGeometry,
  type DataTexture,
  type Material,
  type Mesh,
  type Object3D,
  type Scene,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { WebGPURenderer } from 'three/webgpu';
import { OIDNDenoiser, WebGPUPathTracer } from 'three-gpu-pathtracer/webgpu';
import { initUNetFromURL } from 'oidn-webgpu';
import type { CameraState } from '../editor/cameraBridge';
import { hideOutsideViewWhenOutdoors, letFixturesPassLight } from './captureRules';
import { captureStudioEnvironment } from './environmentCapture';
import {
  addRoomLight,
  autoExposureStep,
  logAverageLuminance,
  logAverageToneMapped,
} from './renderLighting';
import { giveOwnIndexes, installAtlasUvFix, installTextureSlotPadding } from './tracerFixes';
import { WARM_UP_CAMERA, warmUpScene } from './warmUpScene';
import { addWhiteBalance, type OutputMaterial, type WhiteBalanceGains } from './whiteBalanceNode';
import {
  NEUTRAL_BALANCE,
  averageDisplayed,
  averageToneMapped,
  colourBalance,
  whiteBalanceStep,
  type Vec3,
} from './whiteBalance';

/** Open Image Denoise network (Apache 2.0), served from `public/denoiser/`. */
const DENOISER_WEIGHTS_URL = '/denoiser/rt_hdr_alb_nrm.tza';

export const UNSUPPORTED_MESSAGE =
  'This browser cannot make photoreal images (it needs WebGPU). Use the latest Chrome or Edge, and keep the graphics driver up to date.';

/** Null when photoreal images can be made here, otherwise the reason. */
export async function checkPhotorealSupport(): Promise<string | null> {
  const gpu = (navigator as { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
  if (!gpu) return UNSUPPORTED_MESSAGE;
  try {
    return (await gpu.requestAdapter()) ? null : UNSUPPORTED_MESSAGE;
  } catch {
    return UNSUPPORTED_MESSAGE;
  }
}

/**
 * "Use it now" (finish early) needs this many samples per pixel: with fewer, noise removal leaves
 * blotches.
 */
export const MIN_FINISH_SAMPLES = 16;

export type RenderStage = 'preparing' | 'building' | 'compiling' | 'rendering' | 'denoising';

export interface RenderProgress {
  stage: RenderStage;
  /** 0–1 within the stage, or null when unknown. */
  progress: number | null;
  /** Average samples per pixel so far. */
  samples: number;
  samplesPerSecond: number;
}

export interface RenderJob {
  width: number;
  height: number;
  samples: number;
  denoise: boolean;
  camera: CameraState;
  /** The designer's exposure; auto brightness may raise it. */
  exposure: number;
  /** Brighten the image while rendering when it comes out too dark. */
  autoExposure: boolean;
  /** Adjust the white balance while rendering until the colours match the live view. */
  matchColours: boolean;
  /** White-balance gains to start from (default neutral); fixed when `matchColours` is off. */
  whiteBalance?: Vec3;
}

export interface RenderHandlers {
  onProgress: (progress: RenderProgress) => void;
  /**
   * The finished image (a 2D canvas), whether noise removal failed, the exposure and white balance
   * used, and the samples every pixel got (fewer than asked after `finishNow`).
   */
  onComplete: (
    image: HTMLCanvasElement,
    denoiseFailed: boolean,
    exposure: number,
    whiteBalance: Vec3,
    samples: number,
  ) => void;
}

export function makeCamera(state: CameraState, aspect: number): PerspectiveCamera {
  const camera = new PerspectiveCamera(state.fovDeg, aspect, 0.01, 1000);
  camera.position.set(...state.position);
  camera.lookAt(...state.target);
  camera.updateMatrixWorld();
  return camera;
}

const usesUvSet1 = (material: Material | Material[]) =>
  (Array.isArray(material) ? material : [material]).some((m) => {
    const maps = m as Partial<Record<'map' | 'normalMap', Texture | null>>;
    return maps.map?.channel === 1 || maps.normalMap?.channel === 1;
  });

/**
 * Normal maps need tangents. The path tracer would add them to the live geometry (all zero where
 * a mesh has no UV set 0), which changes how the live view shades normal maps. So add them here
 * (from the real-size UV set when the material uses it) and, once the scene is captured, remove
 * every tangent that was not there before — ours and the tracer's.
 */
function addTemporaryTangents(scene: Scene): () => void {
  const withoutTangents = new Set<BufferGeometry>();
  scene.traverse((object) => {
    const mesh = object as Mesh;
    const geometry = mesh.isMesh ? mesh.geometry : null;
    if (!geometry || geometry.attributes.tangent || withoutTangents.has(geometry)) return;
    withoutTangents.add(geometry);
    const { position, normal } = geometry.attributes;
    const uvSet1 = usesUvSet1(mesh.material);
    const uv = uvSet1 ? geometry.attributes.uv1 : geometry.attributes.uv;
    if (!geometry.index || !position || !normal || !uv) return;
    const original = geometry.attributes.uv;
    if (uvSet1) geometry.setAttribute('uv', uv);
    geometry.computeTangents();
    if (uvSet1) {
      if (original) geometry.setAttribute('uv', original);
      else geometry.deleteAttribute('uv');
    }
  });
  return () => {
    for (const geometry of withoutTangents) {
      if (geometry.attributes.tangent) geometry.deleteAttribute('tangent');
    }
  };
}

/**
 * Hides live-view-only meshes (`userData.liveOnly`, e.g. the window masks of the view outside)
 * while the tracer captures the scene: it skips invisible meshes. Returns the undo.
 */
function hideLiveOnly(scene: Scene): () => void {
  const hidden: Object3D[] = [];
  scene.traverse((object) => {
    if (object.userData.liveOnly && object.visible) {
      object.visible = false;
      hidden.push(object);
    }
  });
  return () => {
    for (const object of hidden) object.visible = true;
  };
}

/**
 * The tracer's output material is internal in three-gpu-pathtracer 0.0.28 (pinned):
 * `_blitQuad.material`. `whiteBalance.test.ts` fails if an update moves it. Without it, images
 * simply get no white balance.
 */
function tracerOutputMaterial(tracer: WebGPUPathTracer): OutputMaterial | null {
  const quad = (tracer as unknown as { _blitQuad?: { material?: OutputMaterial } })._blitQuad;
  return quad?.material ?? null;
}

/** The live view from the render camera: its colour balance and brightness (null = unknown). */
interface LiveLook {
  colours: Vec3 | null;
  brightness: number | null;
}

/**
 * The live view from `camera`, as the designer sees it (tone mapped with the live exposure):
 * a small linear render of the live scene. The targets for white balance and auto brightness.
 */
function measureLiveView(scene: Scene, gl: WebGLRenderer, camera: PerspectiveCamera): LiveLook {
  const width = 96;
  const height = Math.max(1, Math.round(width / camera.aspect));
  // No tone mapping into a render target: the pixels stay linear (HDR).
  const target = new WebGLRenderTarget(width, height, { type: FloatType, stencilBuffer: true });
  const previous = gl.getRenderTarget();
  try {
    gl.setRenderTarget(target);
    gl.clear();
    gl.render(scene, camera);
    const pixels = new Float32Array(width * height * 4);
    gl.readRenderTargetPixels(target, 0, 0, width, height, pixels);
    const brightness = logAverageToneMapped(pixels, gl.toneMappingExposure);
    return {
      colours: colourBalance(averageToneMapped(pixels, gl.toneMappingExposure)),
      brightness: brightness > 0 ? brightness : null,
    };
  } catch {
    return { colours: null, brightness: null };
  } finally {
    gl.setRenderTarget(previous);
    target.dispose();
  }
}

/**
 * Photoreal images in the browser: path tracing on WebGPU (three-gpu-pathtracer), then Open Image
 * Denoise. Uses its own canvas and graphics context; the live view is paused meanwhile.
 */
export class PhotorealEngine {
  private environment: DataTexture | null = null;
  private denoiser: OIDNDenoiser | null = null;
  private denoiseFailed = false;
  private disposed = false;
  /** The live view from the render camera (white balance and brightness targets), from setScene. */
  private live: LiveLook = { colours: null, brightness: null };

  private constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly renderer: WebGPURenderer,
    private readonly tracer: WebGPUPathTracer,
    /** White-balance gains applied before tone mapping (null = not available). */
    private readonly whiteBalance: WhiteBalanceGains | null,
  ) {}

  static async create(canvas: HTMLCanvasElement): Promise<PhotorealEngine> {
    installAtlasUvFix(); // textures on UV set 1 (library materials) would turn into one flat colour
    installTextureSlotPadding(); // one set of programs for every room (see `warmUp`)
    const renderer = new WebGPURenderer({ canvas, antialias: false, trackTimestamp: true });
    await renderer.init();
    // three.js falls back to WebGL2 without WebGPU; the path tracer needs real WebGPU.
    if (!(renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend) {
      renderer.dispose();
      throw new Error(UNSUPPORTED_MESSAGE);
    }
    renderer.setPixelRatio(1);
    renderer.toneMapping = ACESFilmicToneMapping; // same as the live view
    const tracer = new WebGPUPathTracer(renderer);
    tracer.minSamples = 1;
    // Programs compile in the background: the page stays responsive (the first compile takes
    // seconds; `warmUp` does it while the designer chooses settings).
    tracer.asyncCompile = true;
    const output = tracerOutputMaterial(tracer);
    const whiteBalance = output ? addWhiteBalance(output) : null;
    if (!whiteBalance) console.warn('Photoreal: white balance unavailable (path tracer changed).');
    return new PhotorealEngine(canvas, renderer, tracer, whiteBalance);
  }

  /**
   * Captures geometry, materials, lights, and environment of the live scene. Call it with the
   * helpers hidden and nothing selected. Blocks for a moment on large rooms (builds the BVH).
   */
  setScene(
    scene: Scene,
    gl: WebGLRenderer,
    camera: PerspectiveCamera,
    options: { roomLight: boolean },
  ): void {
    // First, as the designer sees it: live environment, no room light.
    this.live = measureLiveView(scene, gl, camera);
    this.environment?.dispose();
    this.environment = captureStudioEnvironment(gl);
    const liveEnvironment = scene.environment;
    scene.environment = this.environment;
    giveOwnIndexes(scene); // shared indexes made faces go missing
    const removeTangents = addTemporaryTangents(scene);
    const removeRoomLight = options.roomLight ? addRoomLight(scene) : () => {};
    const showLiveOnly = hideLiveOnly(scene);
    const showOutsideView = hideOutsideViewWhenOutdoors(scene, camera.position);
    const restoreFixtures = letFixturesPassLight(scene);
    try {
      this.tracer.setScene(scene, camera);
    } finally {
      restoreFixtures();
      showOutsideView();
      showLiveOnly();
      removeRoomLight();
      removeTangents();
      scene.environment = liveEnvironment;
    }
  }

  start(job: RenderJob, handlers: RenderHandlers): void {
    const { renderer, tracer } = this;
    this.stop();
    renderer.setSize(job.width, job.height, false);
    renderer.toneMappingExposure = job.exposure;
    let gains: Vec3 = job.whiteBalance ?? NEUTRAL_BALANCE;
    this.whiteBalance?.value.set(...gains);
    const matchColours = job.matchColours && Boolean(this.whiteBalance && this.live.colours);

    this.denoiseFailed = false;
    if (job.denoise) {
      if (!this.denoiser) {
        this.denoiser = new OIDNDenoiser({ initUNetFromURL, auxWeightsUrl: DENOISER_WEIGHTS_URL });
        this.denoiser.addEventListener('error', () => {
          this.denoiseFailed = true;
        });
      }
      tracer.setDenoiser(this.denoiser);
    } else {
      tracer.setDenoiser(null);
    }
    tracer.maxSamples = job.samples;
    tracer.setCamera(makeCamera(job.camera, job.width / job.height));

    // Auto brightness and colours: measure a small copy of the image now and then while samples
    // come in.
    let stage: RenderStage = 'building';
    let samplesDone = 0;
    /** Samples every pixel has (the average runs a little ahead). */
    let samplesEveryPixel = 0;
    let frame = 0;
    const probe = document.createElement('canvas');
    probe.width = 96;
    probe.height = 54;
    const probeContext = probe.getContext('2d', { willReadFrequently: true });

    const onProgress = (event: {
      stage: RenderStage;
      progress: number | null;
      samples?: { min: number; avg: number; samplesPerSecond: number };
    }) => {
      stage = event.stage;
      samplesDone = event.samples?.avg ?? samplesDone;
      samplesEveryPixel = event.samples?.min ?? samplesEveryPixel;
      handlers.onProgress({
        stage: event.stage,
        progress: event.progress,
        samples: event.samples?.avg ?? 0,
        samplesPerSecond: event.samples?.samplesPerSecond ?? 0,
      });
    };
    tracer.addEventListener('progress', onProgress);
    this.removeProgress = () => tracer.removeEventListener('progress', onProgress);
    // Lowering the target to what every pixel already has ends the sampling at the next check
    // (a few times a second); noise removal and `onComplete` follow as usual.
    this.finishEarly = () => {
      if (stage !== 'rendering' || samplesDone < MIN_FINISH_SAMPLES) return false;
      tracer.maxSamples = Math.min(
        job.samples,
        Math.max(MIN_FINISH_SAMPLES, Math.floor(samplesEveryPixel)),
      );
      return true;
    };

    void renderer.setAnimationLoop(() => {
      tracer.renderSample();
      frame++;
      // Settle before the last samples, so the denoised result uses the final exposure + colours.
      if (
        (job.autoExposure || matchColours) &&
        probeContext &&
        frame % (job.samples >= 128 ? 15 : 3) === 0 &&
        stage === 'rendering' &&
        samplesDone >= 2 &&
        samplesDone < job.samples * 0.9
      ) {
        probeContext.drawImage(this.canvas, 0, 0, probe.width, probe.height);
        const pixels = probeContext.getImageData(0, 0, probe.width, probe.height).data;
        if (job.autoExposure) {
          renderer.toneMappingExposure = autoExposureStep(
            renderer.toneMappingExposure,
            logAverageLuminance(pixels),
            job.exposure,
            this.live.brightness, // lighter or darker until it looks like the live view
          );
        }
        if (matchColours) {
          gains = whiteBalanceStep(
            gains,
            colourBalance(averageDisplayed(pixels)),
            this.live.colours,
          );
          this.whiteBalance?.value.set(...gains);
        }
      }
      // Copy right after drawing, in the same task: a WebGPU canvas is only readable until the
      // frame is shown.
      if (tracer.complete || this.denoiseFailed) {
        const image = document.createElement('canvas');
        image.width = job.width;
        image.height = job.height;
        const context = image.getContext('2d');
        if (!context) return;
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, job.width, job.height);
        context.drawImage(this.canvas, 0, 0);
        const failed = this.denoiseFailed;
        const samples = tracer.maxSamples;
        this.stop();
        handlers.onComplete(image, failed, renderer.toneMappingExposure, gains, samples);
      }
    });
  }

  private removeProgress: (() => void) | null = null;
  private rejectPending: ((reason: Error) => void) | null = null;
  private finishEarly: (() => boolean) | null = null;

  /**
   * "Use it now": stops adding samples, removes the noise and completes the image with what it
   * has (at least `MIN_FINISH_SAMPLES` per pixel). False before that many on average.
   */
  finishNow(): boolean {
    return this.finishEarly?.() ?? false;
  }

  /** Renders one picture and resolves when it is finished (video frames). */
  renderOnce(
    job: RenderJob,
    onProgress: (progress: RenderProgress) => void = () => {},
  ): Promise<{
    image: HTMLCanvasElement;
    denoiseFailed: boolean;
    exposure: number;
    whiteBalance: Vec3;
  }> {
    return new Promise((resolve, reject) => {
      this.start(job, {
        onProgress,
        onComplete: (image, denoiseFailed, exposure, whiteBalance) => {
          this.rejectPending = null;
          resolve({ image, denoiseFailed, exposure, whiteBalance });
        },
      });
      this.rejectPending = reject;
    });
  }

  /**
   * Gets the graphics chip ready while the designer chooses settings: compiles the path tracer's
   * programs on a tiny practice scene and loads the noise remover (a few seconds the first time,
   * in the background). The real scene reuses the programs (`warmUpScene`). Fails with "Cancelled."
   * when the engine is disposed meanwhile.
   */
  async warmUp(): Promise<void> {
    const practice = warmUpScene();
    try {
      this.tracer.setScene(practice.scene, makeCamera(WARM_UP_CAMERA, 16 / 9));
      await this.renderOnce({
        width: 64,
        height: 36,
        samples: 1,
        denoise: true,
        camera: WARM_UP_CAMERA,
        exposure: 1,
        autoExposure: false,
        matchColours: false,
      });
    } finally {
      practice.dispose();
    }
  }

  /** Stops the current picture; a waiting `renderOnce` fails with `reason`. */
  cancel(reason: Error = new Error('Cancelled.')): void {
    this.stop();
    this.rejectPending?.(reason);
    this.rejectPending = null;
  }

  /** Stops rendering (the last frame stays on the canvas). */
  stop(): void {
    void this.renderer.setAnimationLoop(null);
    this.removeProgress?.();
    this.removeProgress = null;
    this.finishEarly = null;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.cancel();
    this.tracer.dispose();
    this.environment?.dispose();
    this.renderer.dispose();
  }
}
