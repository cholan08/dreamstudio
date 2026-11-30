import earcut from 'earcut';

export type Vec3 = [number, number, number];

/**
 * Polygon normal with Newell's method. Not normalized: its length is twice the polygon area.
 * `coords` holds x,y,z per corner; the ring is corners `start … start + count - 1`.
 */
export function newellNormal(coords: ArrayLike<number>, start: number, count: number): Vec3 {
  let nx = 0;
  let ny = 0;
  let nz = 0;
  for (let i = 0; i < count; i++) {
    const a = (start + i) * 3;
    const b = (start + ((i + 1) % count)) * 3;
    nx += (coords[a + 1] - coords[b + 1]) * (coords[a + 2] + coords[b + 2]);
    ny += (coords[a + 2] - coords[b + 2]) * (coords[a] + coords[b]);
    nz += (coords[a] - coords[b]) * (coords[a + 1] + coords[b + 1]);
  }
  return [nx, ny, nz];
}

/**
 * Splits one flat polygon (with optional holes) into triangles.
 *
 * @param coords     x,y,z of every corner: outer ring first, then each hole ring.
 * @param holeStarts corner index where each hole ring starts.
 * @param normal     unit normal of the outer ring; output triangles face the same way.
 * @returns corner indices, three per triangle.
 */
export function triangulatePolygon(
  coords: ArrayLike<number>,
  holeStarts: readonly number[],
  normal: Readonly<Vec3>,
): number[] {
  const count = coords.length / 3;

  // Project onto the plane the polygon faces most (drop the largest normal axis).
  const ax = Math.abs(normal[0]);
  const ay = Math.abs(normal[1]);
  const az = Math.abs(normal[2]);
  const [u, v] = az >= ax && az >= ay ? [0, 1] : ax >= ay ? [1, 2] : [2, 0];

  const flat = new Array<number>(count * 2);
  for (let k = 0; k < count; k++) {
    flat[k * 2] = coords[k * 3 + u];
    flat[k * 2 + 1] = coords[k * 3 + v];
  }

  const triangles = earcut(flat, holeStarts.length > 0 ? holeStarts : undefined, 2);

  // The projection can flip orientation, so make every triangle face along `normal`.
  for (let t = 0; t < triangles.length; t += 3) {
    const a = triangles[t] * 3;
    const b = triangles[t + 1] * 3;
    const c = triangles[t + 2] * 3;
    const e1x = coords[b] - coords[a];
    const e1y = coords[b + 1] - coords[a + 1];
    const e1z = coords[b + 2] - coords[a + 2];
    const e2x = coords[c] - coords[a];
    const e2y = coords[c + 1] - coords[a + 1];
    const e2z = coords[c + 2] - coords[a + 2];
    const cx = e1y * e2z - e1z * e2y;
    const cy = e1z * e2x - e1x * e2z;
    const cz = e1x * e2y - e1y * e2x;
    if (cx * normal[0] + cy * normal[1] + cz * normal[2] < 0) {
      const swap = triangles[t + 1];
      triangles[t + 1] = triangles[t + 2];
      triangles[t + 2] = swap;
    }
  }
  return triangles;
}
