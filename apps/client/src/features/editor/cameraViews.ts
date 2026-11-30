import type { CameraView } from '@dreamstudio/shared';

type Vec3 = [number, number, number];

/** Walk mode's look limits (radians): almost straight up or down. */
export const MAX_PITCH = 1.4;

/** Direction the walk camera looks for a turn (yaw) and tilt (pitch); -Z when both are 0. */
export function directionFromLook(yaw: number, pitch: number): Vec3 {
  return [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
}

/** Turn and tilt that look from `position` toward `target`. */
export function lookFromTarget(position: Vec3, target: Vec3): { yaw: number; pitch: number } {
  const dx = target[0] - position[0];
  const dy = target[1] - position[1];
  const dz = target[2] - position[2];
  const horizontal = Math.hypot(dx, dz);
  const yaw = horizontal < 1e-9 ? 0 : Math.atan2(-dx, -dz);
  const pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, Math.atan2(dy, horizontal)));
  return { yaw, pitch };
}

/** "View 1", "View 2"… — the first number not used yet. */
export function nextViewName(views: Pick<CameraView, 'name'>[]): string {
  const used = new Set(views.map((view) => view.name.trim().toLowerCase()));
  for (let n = 1; ; n++) {
    const name = `View ${n}`;
    if (!used.has(name.toLowerCase())) return name;
  }
}
