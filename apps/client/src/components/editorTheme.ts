import { useSyncExternalStore } from 'react';

/**
 * Look of the 3D editor: light (default since 2026-12-17, like the rest of Lov-it) or dark
 * (`.theme-dark` in `index.css`). Remembered in this browser.
 */
export type EditorTheme = 'light' | 'dark';

const STORAGE_KEY = 'dreamstudio.editorTheme';
const listeners = new Set<() => void>();
/** The latest choice, also when storage is blocked. */
let chosen: EditorTheme | null = null;

export function readEditorTheme(stored: string | null): EditorTheme {
  return stored === 'dark' ? 'dark' : 'light';
}

function current(): EditorTheme {
  if (chosen) return chosen;
  try {
    return readEditorTheme(localStorage.getItem(STORAGE_KEY));
  } catch {
    return 'light';
  }
}

export function setEditorTheme(theme: EditorTheme): void {
  chosen = theme;
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // blocked storage: the choice lasts until the page reloads
  }
  for (const listener of listeners) listener();
}

export function useEditorTheme(): EditorTheme {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    current,
    () => 'light',
  );
}
