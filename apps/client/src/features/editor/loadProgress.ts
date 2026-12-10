import { create } from 'zustand';

/**
 * Loading state of the 3D model: whether it is still loading, and the download progress (0–1,
 * or null when unknown / done). Set inside the 3D canvas, shown by an overlay outside it.
 */
export const useLoadProgress = create<{
  loading: boolean;
  fraction: number | null;
  set: (fraction: number | null) => void;
  setLoading: (loading: boolean) => void;
}>()((set) => ({
  loading: false,
  fraction: null,
  set: (fraction) => set({ fraction }),
  setLoading: (loading) => set({ loading }),
}));
