import {
  ACESFilmicToneMapping,
  PerspectiveCamera,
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
import { captureStudioEnvironment } from './environmentCapture';
import { addRoomLight, autoExposureStep, logAverageLuminance } from './renderLighting';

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
}

export interface RenderHandlers {
  onProgress: (progress: RenderProgress) => void;
  /** The finished image (a 2D canvas), whether noise removal failed, and the exposure used. */
  onComplete: (image: HTMLCanvasElement, denoiseFailed: boolean, exposure: number) => void;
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
 * Normal maps need tangents. The path tracer would add them to the live geometry, which changes
 * how the live view shades normal maps. So add them here (from the real-size UV set when the
 * material uses it) and remove them again once the scene is captured.
 */
function addTemporaryTangents(scene: Scene): () => void {
  const added: BufferGeometry[] = [];
  scene.traverse((object) => {
    const mesh = object as Mesh;
    const geometry = mesh.isMesh ? mesh.geometry : null;
    if (!geometry || geometry.attributes.tangent || added.includes(geometry)) return;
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
    added.push(geometry);
  });
  return () => {
    for (const geometry of added) geometry.deleteAttribute('tangent');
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
 * Photoreal images in the browser: path tracing on WebGPU (three-gpu-pathtracer), then Open Image
 * Denoise. Uses its own canvas and graphics context; the live view is paused meanwhile.
 */
export class PhotorealEngine {
  private environment: DataTexture | null = null;
  private denoiser: OIDNDenoiser | null = null;
  private denoiseFailed = false;
  private disposed = false;

  private constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly renderer: WebGPURenderer,
    private readonly tracer: WebGPUPathTracer,
  ) {}

  static async create(canvas: HTMLCanvasElement): Promise<PhotorealEngine> {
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
    return new PhotorealEngine(canvas, renderer, tracer);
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
    this.environment?.dispose();
    this.environment = captureStudioEnvironment(gl);
    const liveEnvironment = scene.environment;
    scene.environment = this.environment;
    const removeTangents = addTemporaryTangents(scene);
    const removeRoomLight = options.roomLight ? addRoomLight(scene) : () => {};
    const showLiveOnly = hideLiveOnly(scene);
    try {
      this.tracer.setScene(scene, camera);
    } finally {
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

    // Auto brightness: measure a small copy of the image now and then while samples come in.
    let stage: RenderStage = 'building';
    let samplesDone = 0;
    let frame = 0;
    const probe = document.createElement('canvas');
    probe.width = 96;
    probe.height = 54;
    const probeContext = probe.getContext('2d', { willReadFrequently: true });

    const onProgress = (event: {
      stage: RenderStage;
      progress: number | null;
      samples?: { avg: number; samplesPerSecond: number };
    }) => {
      stage = event.stage;
      samplesDone = event.samples?.avg ?? samplesDone;
      handlers.onProgress({
        stage: event.stage,
        progress: event.progress,
        samples: event.samples?.avg ?? 0,
        samplesPerSecond: event.samples?.samplesPerSecond ?? 0,
      });
    };
    tracer.addEventListener('progress', onProgress);
    this.removeProgress = () => tracer.removeEventListener('progress', onProgress);

    void renderer.setAnimationLoop(() => {
      tracer.renderSample();
      frame++;
      // Settle before the last samples, so the denoised result uses the final exposure.
      if (
        job.autoExposure &&
        probeContext &&
        frame % (job.samples >= 128 ? 15 : 3) === 0 &&
        stage === 'rendering' &&
        samplesDone >= 2 &&
        samplesDone < job.samples * 0.9
      ) {
        probeContext.drawImage(this.canvas, 0, 0, probe.width, probe.height);
        const pixels = probeContext.getImageData(0, 0, probe.width, probe.height).data;
        renderer.toneMappingExposure = autoExposureStep(
          renderer.toneMappingExposure,
          logAverageLuminance(pixels),
          job.exposure,
        );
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
        this.stop();
        handlers.onComplete(image, failed, renderer.toneMappingExposure);
      }
    });
  }

  private removeProgress: (() => void) | null = null;
  private rejectPending: ((reason: Error) => void) | null = null;

  /** Renders one picture and resolves when it is finished (video frames). */
  renderOnce(
    job: RenderJob,
    onProgress: (progress: RenderProgress) => void = () => {},
  ): Promise<{ image: HTMLCanvasElement; denoiseFailed: boolean; exposure: number }> {
    return new Promise((resolve, reject) => {
      this.start(job, {
        onProgress,
        onComplete: (image, denoiseFailed, exposure) => {
          this.rejectPending = null;
          resolve({ image, denoiseFailed, exposure });
        },
      });
      this.rejectPending = reject;
    });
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
