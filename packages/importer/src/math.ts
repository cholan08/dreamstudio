/**
 * 4×4 matrix, row-major like COLLADA `<matrix>`: element (row r, column c) is at index `r * 4 + c`.
 * Points are column vectors: p' = M · p.
 */
export type Mat4 = Float64Array;

export function identity(): Mat4 {
  const m = new Float64Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}

/** Returns a · b (apply b first, then a). */
export function multiply(a: Mat4, b: Mat4): Mat4 {
  const out = new Float64Array(16);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      out[r * 4 + c] =
        a[r * 4] * b[c] +
        a[r * 4 + 1] * b[4 + c] +
        a[r * 4 + 2] * b[8 + c] +
        a[r * 4 + 3] * b[12 + c];
    }
  }
  return out;
}

export function fromValues(values: ArrayLike<number>): Mat4 {
  return values.length === 16 ? Float64Array.from(values) : identity();
}

export function translation(x: number, y: number, z: number): Mat4 {
  const m = identity();
  m[3] = x;
  m[7] = y;
  m[11] = z;
  return m;
}

export function scaling(x: number, y: number, z: number): Mat4 {
  const m = identity();
  m[0] = x;
  m[5] = y;
  m[10] = z;
  return m;
}

/** Rotation around an axis, angle in degrees (right-handed). */
export function rotation(axisX: number, axisY: number, axisZ: number, degrees: number): Mat4 {
  const length = Math.hypot(axisX, axisY, axisZ);
  if (length === 0) return identity();
  const x = axisX / length;
  const y = axisY / length;
  const z = axisZ / length;
  const angle = (degrees * Math.PI) / 180;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const t = 1 - c;
  const m = identity();
  m[0] = c + x * x * t;
  m[1] = x * y * t - z * s;
  m[2] = x * z * t + y * s;
  m[4] = y * x * t + z * s;
  m[5] = c + y * y * t;
  m[6] = y * z * t - x * s;
  m[8] = z * x * t - y * s;
  m[9] = z * y * t + x * s;
  m[10] = c + z * z * t;
  return m;
}

/** Determinant of the 3×3 rotation/scale part. Negative means the matrix mirrors geometry. */
export function det3(m: Mat4): number {
  return (
    m[0] * (m[5] * m[10] - m[6] * m[9]) -
    m[1] * (m[4] * m[10] - m[6] * m[8]) +
    m[2] * (m[4] * m[9] - m[5] * m[8])
  );
}
