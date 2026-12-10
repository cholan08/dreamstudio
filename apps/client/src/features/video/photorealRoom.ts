import type { Scene, WebGLRenderer } from 'three';
import type { CameraState } from '../editor/cameraBridge';
import { makeCamera, PhotorealEngine, type RenderProgress } from '../render/photoreal';
import type { Vec3 } from '../render/whiteBalance';
import { VideoCancelled, type RoomRenderer } from './videoEngine';

/** Samples per pixel for each video frame (the denoiser cleans up the rest). */
export const VIDEO_FRAME_SAMPLES = { draft: 16, standard: 48, high: 128 } as const;
export type VideoFrameQuality = keyof typeof VIDEO_FRAME_SAMPLES;
/** Samples for the one test frame that sets the brightness of the whole video. */
const EXPOSURE_PROBE_SAMPLES = 48;

export interface PhotorealVideoOptions {
  width: number;
  height: number;
  quality: VideoFrameQuality;
  denoise: boolean;
  roomLight: boolean;
  autoExposure: boolean;
  /** White balance so the colours match the live view (measured once, like the brightness). */
  matchColours: boolean;
  /** The designer's exposure. */
  exposure: number;
}

/**
 * "Photoreal" look: every frame path traced (WebGPU) and denoised. The scene is captured once;
 * only the camera moves. Brightness and colours are fixed for the whole video (no flicker):
 * measured once on a test frame when auto brightness / colour matching is on. The same noise pattern is used every frame
 * (stable noise), which also keeps the video calm.
 */
export class PhotorealRoomRenderer implements RoomRenderer {
  private constructor(
    private readonly engine: PhotorealEngine,
    private readonly options: PhotorealVideoOptions,
    private exposure: number,
    private readonly whiteBalance: Vec3,
  ) {}

  /** Prepares the path tracer; `probe` is the camera for the brightness test frame. */
  static async create(
    scene: Scene,
    gl: WebGLRenderer,
    probe: CameraState,
    options: PhotorealVideoOptions,
    onProgress: (progress: RenderProgress) => void,
  ): Promise<PhotorealRoomRenderer> {
    const engine = await PhotorealEngine.create(document.createElement('canvas'));
    try {
      engine.setScene(scene, gl, makeCamera(probe, options.width / options.height), {
        roomLight: options.roomLight,
      });
      let exposure = options.exposure;
      // The first picture also compiles the graphics programs (can take a while).
      const test = await engine.renderOnce(
        {
          width: options.width,
          height: options.height,
          samples: EXPOSURE_PROBE_SAMPLES,
          denoise: options.denoise,
          camera: probe,
          exposure,
          autoExposure: options.autoExposure,
          matchColours: options.matchColours,
        },
        onProgress,
      );
      if (options.autoExposure) exposure = test.exposure;
      return new PhotorealRoomRenderer(engine, options, exposure, test.whiteBalance);
    } catch (error) {
      engine.dispose();
      throw error;
    }
  }

  /** Exposure used for every frame (after auto brightness). */
  get frameExposure(): number {
    return this.exposure;
  }

  async render(state: CameraState): Promise<HTMLCanvasElement> {
    const { image } = await this.engine.renderOnce({
      width: this.options.width,
      height: this.options.height,
      samples: VIDEO_FRAME_SAMPLES[this.options.quality],
      denoise: this.options.denoise,
      camera: state,
      exposure: this.exposure,
      autoExposure: false,
      matchColours: false,
      whiteBalance: this.whiteBalance,
    });
    return image;
  }

  cancel(): void {
    this.engine.cancel(new VideoCancelled());
  }

  dispose(): void {
    this.engine.dispose();
  }
}
