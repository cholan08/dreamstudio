import { useEffect } from 'react';
import { useEditorStore } from './editorStore';

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/**
 * Ctrl+Z undo · Ctrl+Y or Ctrl+Shift+Z redo · Ctrl+D duplicates the selected furniture ·
 * Esc cancels placing, then clears the selection · Delete removes the selected light or furniture.
 */
export function useEditorShortcuts() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTyping(event.target)) return;
      const store = useEditorStore.getState();
      const modifier = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (modifier && key === 'z' && !event.shiftKey) {
        event.preventDefault();
        store.undo();
      } else if (modifier && (key === 'y' || (key === 'z' && event.shiftKey))) {
        event.preventDefault();
        store.redo();
      } else if (modifier && key === 'd' && store.selectedObjectId) {
        event.preventDefault();
        store.duplicateObject(store.selectedObjectId);
      } else if (event.key === 'Escape') {
        if (store.placingModelId) store.startPlacing(null);
        else store.clearSelection();
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
        if (store.selectedLightId) {
          event.preventDefault();
          store.removeLight(store.selectedLightId);
        } else if (store.selectedObjectId) {
          event.preventDefault();
          store.removeObject(store.selectedObjectId);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
