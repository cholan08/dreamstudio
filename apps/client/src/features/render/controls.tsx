import type { ReactNode } from 'react';
import type { CameraView } from '@dreamstudio/shared';
import type { CameraState } from '../editor/cameraBridge';

/** Waits a few screen frames (lets React and the 3D view apply a change). */
export const nextFrames = (count: number) =>
  new Promise<void>((resolve) => {
    let left = count;
    const step = () => (--left <= 0 ? resolve() : requestAnimationFrame(step));
    requestAnimationFrame(step);
  });

export const viewState = ({ mode, position, target, fovDeg }: CameraView): CameraState => ({
  mode,
  position,
  target,
  fovDeg,
});

/** Segmented buttons for one choice. */
export function Choice<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex rounded-md bg-neutral-100 p-0.5">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          className={`flex-1 rounded px-2 py-1 text-xs ${
            value === option.value ? 'bg-white font-medium shadow-sm' : 'text-neutral-600'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <span className="text-xs font-medium text-neutral-700">{label}</span>
      {children}
    </div>
  );
}
