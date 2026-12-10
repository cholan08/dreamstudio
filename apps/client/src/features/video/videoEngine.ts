import {
  ACESFilmicToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  WebGLRenderer,
  type Scene,
  type Texture,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  BufferTarget,
  CanvasSource,
  canEncodeVideo,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
} from 'mediabunny';
import type { CameraState } from '../editor/cameraBridge';
import { drawWatermark } from '../render/renderOutput';
import { drawTitleCard, type Branding } from './titleCard';
import { videoTimeline, type VideoPart } from './cameraPath';

export interface VideoJob {
  width: number;
  height: number;
  fps: number;
  /** Camera at a moment of the path (seconds from the start of the path). */
  path: (seconds: number) => CameraState;
  pathSeconds: number;
  intro: boolean;
  outro: boolean;
  watermark: boolean;
  branding: Branding;
  projectName: string;
}

export interface VideoProgress {
  frame: number;
  frames: number;
}

export class VideoCancelled extends Error {
  constructor() {
    super('Cancelled.');
  }
}

/** Draws the room as seen by a camera; returns the picture (same size as the video). */
export interface RoomRenderer {
  render(state: CameraState): CanvasImageSource | Promise<CanvasImageSource>;
  /** Stops a picture in progress (its render then fails with VideoCancelled). */
  cancel?(): void;
  dispose(): void;
}

const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * Puts a video together: room pictures from a RoomRenderer, branded intro / outro cards with
 * fades, the logo in the corner. Plays it as a preview or encodes it to MP4 (H.264, WebCodecs).
 */
export class VideoComposer {
  private readonly output2d: CanvasRenderingContext2D;
  private previewFrame = 0;
  private cancelled = false;

  constructor(
    /** The 2D canvas that shows (and records) the finished frames. */
    readonly canvas: HTMLCanvasElement,
    private readonly job: VideoJob,
    private readonly room: RoomRenderer,
  ) {
    canvas.width = job.width;
    canvas.height = job.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser cannot draw video frames.');
    this.output2d = context;
  }

  get timeline() {
    return videoTimeline(this.job.pathSeconds, this.job.intro, this.job.outro);
  }

  /** Draws the frame at a moment of the video into the output canvas. */
  async drawFrame(seconds: number): Promise<void> {
    const part: VideoPart = this.timeline.at(seconds);
    const { width, height } = this.job;
    const context = this.output2d;
    if (part.kind === 'path') {
      const picture = await this.room.render(this.job.path(part.pathSeconds));
      context.globalAlpha = 1;
      context.drawImage(picture, 0, 0, width, height);
      if (this.job.watermark) {
        drawWatermark(context, { text: this.job.branding.name, logo: this.job.branding.logo });
      }
      if (part.card && part.cardAlpha > 0) this.drawCard(part.card, part.cardAlpha);
    } else {
      context.clearRect(0, 0, width, height);
      this.drawCard(part.kind, 1);
    }
  }

  private drawCard(kind: 'intro' | 'outro', alpha: number) {
    const context = this.output2d;
    context.save();
    context.globalAlpha = alpha;
    drawTitleCard(
      context,
      this.job.width,
      this.job.height,
      this.job.branding,
      kind,
      this.job.projectName,
    );
    context.restore();
  }

  /** Plays the video in the canvas at normal speed (no file); `onEnd` when finished. */
  preview(onTime: (seconds: number) => void, onEnd: () => void): void {
    this.stopPreview();
    const start = performance.now();
    const { total } = this.timeline;
    const step = async () => {
      const seconds = (performance.now() - start) / 1000;
      if (seconds >= total) {
        await this.drawFrame(total);
        this.previewFrame = 0;
        onEnd();
        return;
      }
      await this.drawFrame(seconds);
      onTime(seconds);
      if (this.previewFrame) this.previewFrame = requestAnimationFrame(() => void step());
    };
    this.previewFrame = requestAnimationFrame(() => void step());
  }

  stopPreview(): void {
    if (this.previewFrame) cancelAnimationFrame(this.previewFrame);
    this.previewFrame = 0;
  }

  /** Renders every frame and encodes the MP4. */
  async encode(onProgress: (progress: VideoProgress) => void): Promise<Blob> {
    this.stopPreview();
    this.cancelled = false;
    const { width, height, fps } = this.job;
    const supported = await canEncodeVideo('avc', {
      width,
      height,
      frameRate: fps,
      quality: QUALITY_HIGH,
    });
    if (!supported) {
      throw new Error(
        `This browser cannot encode ${width} × ${height} MP4 video. Try a smaller size, or the latest Chrome or Edge.`,
      );
    }
    const target = new BufferTarget();
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
    const source = new CanvasSource(this.canvas, {
      codec: 'avc',
      quality: QUALITY_HIGH,
      keyFrameInterval: 2,
    });
    output.addVideoTrack(source, { frameRate: fps });
    await output.start();

    const frames = Math.max(1, Math.round(this.timeline.total * fps));
    try {
      for (let frame = 0; frame < frames; frame++) {
        if (this.cancelled) throw new VideoCancelled();
        const seconds = frame / fps;
        await this.drawFrame(seconds);
        if (this.cancelled) throw new VideoCancelled();
        await source.add(seconds, 1 / fps);
        onProgress({ frame: frame + 1, frames });
        if (frame % 5 === 0) await nextTask(); // keep the page responsive
      }
      await output.finalize();
    } catch (error) {
      await output.cancel().catch(() => {});
      throw error;
    }
    if (!target.buffer) throw new Error('The video file is empty.');
    return new Blob([target.buffer], { type: 'video/mp4' });
  }

  cancel(): void {
    this.cancelled = true;
    this.stopPreview();
    this.room.cancel?.();
  }
}

/**
 * "Quick" look: each frame drawn like the live view (WebGL, shadows, studio light) by a
 * second renderer at the video size. The live view must be paused (store `rendering` flag).
 */
export class QuickRoomRenderer implements RoomRenderer {
  private readonly gl: WebGLRenderer;
  private readonly camera = new PerspectiveCamera(50, 1, 0.01, 1000);
  private readonly environment: Texture;
  private readonly liveEnvironment: Texture | null;
  private disposed = false;

  constructor(
    private readonly scene: Scene,
    width: number,
    height: number,
    exposure: number,
  ) {
    // Stencil: the view outside shows only through windows, as in the live view.
    this.gl = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, stencil: true });
    this.gl.setPixelRatio(1);
    this.gl.setSize(width, height, false);
    this.gl.toneMapping = ACESFilmicToneMapping;
    this.gl.toneMappingExposure = exposure;
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = PCFShadowMap;
    this.camera.aspect = width / height;

    // The live studio light belongs to the live renderer; make one for this renderer.
    const pmrem = new PMREMGenerator(this.gl);
    const room = new RoomEnvironment();
    this.environment = pmrem.fromScene(room, 0.04).texture;
    room.dispose();
    pmrem.dispose();
    this.liveEnvironment = scene.environment;
    scene.environment = this.environment;
  }

  render(state: CameraState): HTMLCanvasElement {
    this.camera.fov = state.fovDeg;
    this.camera.position.set(...state.position);
    this.camera.lookAt(...state.target);
    this.camera.updateProjectionMatrix();
    this.gl.render(this.scene, this.camera);
    return this.gl.domElement;
  }

  /** Frees the renderer and gives the live view its studio light back. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.scene.environment === this.environment) this.scene.environment = this.liveEnvironment;
    this.environment.dispose();
    this.gl.dispose();
    this.gl.forceContextLoss();
  }
}
