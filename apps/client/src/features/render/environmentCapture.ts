import {
  CubeCamera,
  DataTexture,
  DataUtils,
  EquirectangularReflectionMapping,
  FloatType,
  HalfFloatType,
  LinearFilter,
  RepeatWrapping,
  RGBAFormat,
  ShaderMaterial,
  WebGLCubeRenderTarget,
  WebGLRenderTarget,
  type CubeTexture,
  type WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

type Vec3 = [number, number, number];

/**
 * Direction for a point of a flat (equirectangular) environment image, u and v in 0–1.
 * Same layout the path tracer reads: u = 0.5 looks along +X, v = 1 is straight up.
 */
export function equirectUvToDirection(u: number, v: number): Vec3 {
  const theta = (u - 0.5) * 2 * Math.PI;
  const phi = (1 - v) * Math.PI;
  const s = Math.sin(phi);
  return [s * Math.cos(theta), Math.cos(phi), s * Math.sin(theta)];
}

/** The reverse: where a direction lands in the flat image. */
export function equirectDirectionToUv([x, y, z]: Vec3): [number, number] {
  const u = Math.atan2(z, x) / (2 * Math.PI) + 0.5;
  const v = 1 - Math.acos(Math.max(-1, Math.min(1, y))) / Math.PI;
  return [u, v];
}

/** Draws a cube map into a flat image; the GLSL mirrors `equirectUvToDirection`. */
class CubeToFlatMaterial extends ShaderMaterial {
  constructor(cube: CubeTexture) {
    super({
      uniforms: { cube: { value: cube } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }`,
      // Render-target cube maps need no x flip (only loaded cube images do).
      fragmentShader: /* glsl */ `
        uniform samplerCube cube;
        varying vec2 vUv;
        void main() {
          float theta = (vUv.x - 0.5) * 6.283185307179586;
          float phi = (1.0 - vUv.y) * 3.141592653589793;
          float s = sin(phi);
          vec3 direction = vec3(s * cos(theta), cos(phi), s * sin(theta));
          gl_FragColor = textureCube(cube, direction);
        }`,
      depthTest: false,
      depthWrite: false,
    });
  }
}

/**
 * The studio environment of the live view as a flat HDR image (plain pixel data, so the
 * WebGPU path tracer can read it too). Rendered with the live WebGL renderer.
 */
export function captureStudioEnvironment(gl: WebGLRenderer, width = 1024, height = 512) {
  const cubeTarget = new WebGLCubeRenderTarget(256, { type: HalfFloatType });
  const flatTarget = new WebGLRenderTarget(width, height, { type: FloatType });
  const room = new RoomEnvironment();
  const material = new CubeToFlatMaterial(cubeTarget.texture);
  const quad = new FullScreenQuad(material);
  const previousTarget = gl.getRenderTarget();
  const previousAutoClear = gl.autoClear;
  try {
    new CubeCamera(0.1, 100, cubeTarget).update(gl, room);
    gl.autoClear = true;
    gl.setRenderTarget(flatTarget);
    quad.render(gl);

    const pixels = new Float32Array(width * height * 4);
    gl.readRenderTargetPixels(flatTarget, 0, 0, width, height, pixels);
    // Half floats: filterable on every WebGPU device (32-bit floats are not).
    const half = new Uint16Array(pixels.length);
    for (let i = 0; i < pixels.length; i++) half[i] = DataUtils.toHalfFloat(pixels[i]!);

    const texture = new DataTexture(half, width, height, RGBAFormat, HalfFloatType);
    texture.mapping = EquirectangularReflectionMapping;
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.minFilter = LinearFilter;
    texture.magFilter = LinearFilter;
    texture.needsUpdate = true;
    return texture;
  } finally {
    gl.setRenderTarget(previousTarget);
    gl.autoClear = previousAutoClear;
    quad.dispose();
    material.dispose();
    room.dispose();
    cubeTarget.dispose();
    flatTarget.dispose();
  }
}
