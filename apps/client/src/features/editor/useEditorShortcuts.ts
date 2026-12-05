import { useEffect, useRef } from 'react';
import { useEditorStore } from './editorStore';
import { doorsOf } from './selectionGroups';
import { TOOLS } from './workspace/tools';

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

interface ShortcutOptions {
  /** Keys of all visible parts (for Ctrl+A). */
  visibleKeys: () => string[];
  onShowShortcuts: () => void;
}

/**
 * Ctrl+Z / Ctrl+Y undo / redo · Ctrl+A select all · Ctrl+D duplicate · Delete removes ·
 * Esc cancels placing, then clears the selection, then leaves presenting · G / R move / turn
 * handle · O opens doors · P presents · 1–7 tools · ? shortcuts.
 */
export function useEditorShortcuts(options: ShortcutOptions) {
  const latest = useRef(options);
  latest.current = options;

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
      } else if (modifier && key === 'd') {
        event.preventDefault();
        if (store.selectedItem) store.duplicateItem(store.selectedItem);
      } else if (modifier && key === 'a') {
        event.preventDefault();
        store.select(latest.current.visibleKeys());
      } else if (modifier) {
        return;
      } else if (event.key === 'Escape') {
        if (store.placing) store.startPlacing(null);
        else if (store.selected.length > 0 || store.selectedItem) store.clearSelection();
        else if (store.presenting) store.setPresenting(false);
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
        if (store.selectedItem) {
          event.preventDefault();
          store.removeItem(store.selectedItem);
        }
      } else if (key === 'g' && store.selectedItem) {
        store.setTransformMode('move');
      } else if (key === 'r' && store.selectedItem) {
        store.setTransformMode('rotate');
      } else if (key === 'o' && store.model && store.selected.length > 0) {
        const doors = doorsOf(store.model, store.selected);
        if (doors.length > 0) store.setDoorsOpen(doors);
      } else if (key === 'p') {
        store.setPresenting(!store.presenting);
      } else if (event.key === '?') {
        latest.current.onShowShortcuts();
      } else if (!store.presenting) {
        const tool = TOOLS.find((item) => item.key === event.key);
        if (tool) store.openTool(tool.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
