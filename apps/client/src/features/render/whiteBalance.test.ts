import { ShaderChunk } from 'three';
// The path tracer's own source, to check that what we wrap is still there.
import tracerSource from '../../../node_modules/three-gpu-pathtracer/src/webgpu/WebGPUPathTracer.js?raw';
import outputMaterialSource from '../../../node_modules/three-gpu-pathtracer/src/webgpu/materials/RenderToScreenMaterial.js?raw';
import { describe, expect, it } from 'vitest';
import {
  acesFilmic,
  averageDisplayed,
  averageToneMapped,
  colourBalance,
  NEUTRAL_BALANCE,
  whiteBalanceStep,
  type Vec3,
} from './whiteBalance';

const luminance = ([r, g, b]: Vec3) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

describe('ACES on the CPU', () => {
  it("uses three.js's ACES Filmic constants (fails when a three.js update changes them)", () => {
    const chunk = ShaderChunk.tonemapping_pars_fragment;
    for (const constant of [
      '0.0245786',
      '0.000090537',
      '0.983729',
      '0.4329510',
      '0.238081',
      'vec3( 0.59719, 0.07600, 0.02840 )',
      'vec3( 0.35458, 0.90834, 0.13383 )',
      'vec3( 0.04823, 0.01566, 0.83777 )',
      'vec3(  1.60475, -0.10208, -0.00327 )',
      'vec3( -0.53108,  1.10813, -0.07276 )',
      'vec3( -0.07367, -0.00605,  1.07602 )',
      'color *= toneMappingExposure / 0.6;',
    ]) {
      expect(chunk).toContain(constant);
    }
  });

  it('keeps grey grey, maps black to black and clips bright light at 1', () => {
    const grey = acesFilmic([0.18, 0.18, 0.18], 1);
    expect(grey[0]).toBeCloseTo(0.213, 2);
    expect(grey[1]).toBeCloseTo(grey[0], 4);
    expect(grey[2]).toBeCloseTo(grey[0], 3);
    expect(acesFilmic([0, 0, 0], 1).every((v) => Math.abs(v) < 1e-3)).toBe(true);
    expect(acesFilmic([100, 100, 100], 1)).toEqual([1, 1, 1]);
    // More exposure = brighter.
    expect(acesFilmic([0.18, 0.18, 0.18], 2)[1]).toBeGreaterThan(grey[1]);
  });

  it('averages linear pixels after tone mapping, skipping broken values', () => {
    const pixels = [0.18, 0.18, 0.18, 1, Number.NaN, 0, 0, 1];
    const average = averageToneMapped(pixels, 1);
    expect(average[0]).toBeCloseTo(0.213, 2);
  });
});

describe('colour balance', () => {
  it('reads 8-bit sRGB pixels as linear light', () => {
    const [r, g, b] = averageDisplayed([255, 128, 0, 255, 255, 128, 0, 255]);
    expect(r).toBeCloseTo(1, 5);
    expect(g).toBeCloseTo(0.2158, 3);
    expect(b).toBe(0);
  });

  it('takes the brightness out; too dark to tell = null', () => {
    const balance = colourBalance([0.4, 0.2, 0.1])!;
    expect(luminance(balance)).toBeCloseTo(1, 6);
    expect(balance[0] / balance[2]).toBeCloseTo(4, 6);
    expect(colourBalance([0, 0, 0])).toBeNull();
  });
});

describe('white balance steps', () => {
  /** A warm room: the picture's colour = scene colour × gains (a simple linear camera). */
  const warmRoom: Vec3 = [1.4, 1.0, 0.55];
  const shoot = (gains: Vec3) =>
    colourBalance([warmRoom[0] * gains[0], warmRoom[1] * gains[1], warmRoom[2] * gains[2]]);

  it('moves the picture to the live view colours in a few steps, keeping brightness', () => {
    const liveView = colourBalance([1.1, 1.0, 0.9]);
    let gains = NEUTRAL_BALANCE;
    for (let step = 0; step < 12; step++) gains = whiteBalanceStep(gains, shoot(gains), liveView);
    const result = shoot(gains)!;
    for (let i = 0; i < 3; i++) expect(result[i]).toBeCloseTo(liveView![i]!, 2);
    expect(luminance(gains)).toBeCloseTo(1, 6);
    expect(gains[0]).toBeLessThan(1); // less red
    expect(gains[2]).toBeGreaterThan(1); // more blue
  });

  it('never pushes red or blue more than 2× away from green', () => {
    for (const extreme of [colourBalance([0.01, 0.01, 1]), colourBalance([1, 0.01, 0.01])]) {
      let gains = NEUTRAL_BALANCE;
      for (let step = 0; step < 30; step++) gains = whiteBalanceStep(gains, shoot(gains), extreme);
      for (const channel of [0, 2]) {
        const ratio = gains[channel]! / gains[1];
        expect(ratio).toBeGreaterThanOrEqual(0.5 - 1e-9);
        expect(ratio).toBeLessThanOrEqual(2 + 1e-9);
      }
      expect(luminance(gains)).toBeCloseTo(1, 6);
      // Worst case (red ½, blue 2× green, brightness kept): blue ≈ 2.07.
      for (const gain of gains) expect(gain).toBeLessThan(2.1);
    }
  });

  it('changes nothing when either colour is unknown', () => {
    const gains: Vec3 = [0.9, 1, 1.2];
    expect(whiteBalanceStep(gains, null, [1, 1, 1])).toBe(gains);
    expect(whiteBalanceStep(gains, [1, 1, 1], null)).toBe(gains);
  });
});

describe('white balance in the path tracer (three-gpu-pathtracer 0.0.28)', () => {
  it('still draws its picture with the output material we wrap (fails when an update moves it)', () => {
    expect(tracerSource).toContain(
      'this._blitQuad = new FullScreenQuad( new RenderToScreenNodeMaterial() );',
    );
    expect(tracerSource).toContain('blitQuad.render( renderer );');
    // Colour before tone mapping: the material itself does none (NoToneMapping).
    expect(outputMaterialSource).toContain(
      'toneMapping( NoToneMapping, 1.0, getFadedColorFn( texUV ) )',
    );
    expect(outputMaterialSource).toContain(
      'this.colorNode = vec4( toneMappingNode.rgb, toneMappingNode.a );',
    );
  });
});
