import { describe, expect, it } from 'vitest';
import { newellNormal, triangulatePolygon, type Vec3 } from '../src/geometry/triangulate.js';

/** Total area of the triangles, and whether each faces along `normal`. */
function inspect(coords: number[], triangles: number[], normal: Vec3) {
  let area = 0;
  let allFacingNormal = true;
  for (let t = 0; t < triangles.length; t += 3) {
    const [a, b, c] = [triangles[t]! * 3, triangles[t + 1]! * 3, triangles[t + 2]! * 3];
    const e1 = [
      coords[b]! - coords[a]!,
      coords[b + 1]! - coords[a + 1]!,
      coords[b + 2]! - coords[a + 2]!,
    ];
    const e2 = [
      coords[c]! - coords[a]!,
      coords[c + 1]! - coords[a + 1]!,
      coords[c + 2]! - coords[a + 2]!,
    ];
    const cross = [
      e1[1]! * e2[2]! - e1[2]! * e2[1]!,
      e1[2]! * e2[0]! - e1[0]! * e2[2]!,
      e1[0]! * e2[1]! - e1[1]! * e2[0]!,
    ];
    area += Math.hypot(cross[0]!, cross[1]!, cross[2]!) / 2;
    if (cross[0]! * normal[0] + cross[1]! * normal[1] + cross[2]! * normal[2] < 0)
      allFacingNormal = false;
  }
  return { area, allFacingNormal };
}

const unit = (v: Vec3): Vec3 => {
  const length = Math.hypot(...v);
  return [v[0] / length, v[1] / length, v[2] / length];
};

describe('triangulatePolygon', () => {
  it('splits a square into two triangles', () => {
    const square = [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0];
    const normal = unit(newellNormal(square, 0, 4));
    expect(normal).toEqual([0, 0, 1]);
    const triangles = triangulatePolygon(square, [], normal);
    expect(triangles).toHaveLength(6);
    expect(inspect(square, triangles, normal)).toEqual({ area: 1, allFacingNormal: true });
  });

  it('handles a concave L-shape (like an L-shaped countertop)', () => {
    // 2×2 square with the top-right 1×1 corner removed → area 3. Standing upright (facing −y).
    const shape = [0, 0, 0, 0, 0, 2, 1, 0, 2, 1, 0, 1, 2, 0, 1, 2, 0, 0];
    const normal = unit(newellNormal(shape, 0, 6));
    const triangles = triangulatePolygon(shape, [], normal);
    expect(triangles).toHaveLength(12);
    const result = inspect(shape, triangles, normal);
    expect(result.area).toBeCloseTo(3);
    expect(result.allFacingNormal).toBe(true);
  });

  it('keeps a hole open (like a sink cut-out)', () => {
    const outer = [0, 0, 0, 4, 0, 0, 4, 4, 0, 0, 4, 0];
    const hole = [1, 1, 0, 1, 3, 0, 3, 3, 0, 3, 1, 0];
    const coords = [...outer, ...hole];
    const normal = unit(newellNormal(outer, 0, 4));
    const triangles = triangulatePolygon(coords, [4], normal);
    const result = inspect(coords, triangles, normal);
    expect(result.area).toBeCloseTo(16 - 4);
    expect(result.allFacingNormal).toBe(true);
  });
});
