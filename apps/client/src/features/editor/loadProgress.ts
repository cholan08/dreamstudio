import { create } from 'zustand';

/** Download progress of the 3D model (0–1), or null when unknown / done. */
export const useLoadProgress = create<{
  fraction: number | null;
  set: (fraction: number | null) => void;
}>()((set) => ({
  fraction: null,
  set: (fraction) => set({ fraction }),
}));
