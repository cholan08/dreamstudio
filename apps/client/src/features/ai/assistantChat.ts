import { create } from 'zustand';
import type { CommandResult } from './assistantRunner';

/** One message in the Assistant drawer. */
export interface ChatTurn {
  id: string;
  role: 'designer' | 'assistant';
  text: string;
  /** Assistant: what each command did. */
  results?: CommandResult[];
  /** Assistant: suggestions the server could not use (unknown material or model). */
  dropped?: number;
  /** Assistant: the editor revision right after its changes (Undo only while nothing came after). */
  revisionAfter?: number;
  undone?: boolean;
  /** The request failed (shown in red; not sent back to Claude as history). */
  error?: boolean;
}

interface ChatState {
  /** The version (import) the conversation belongs to: another version starts a new one. */
  importId: string | null;
  turns: ChatTurn[];
  forImport: (importId: string | null) => void;
  add: (turn: Omit<ChatTurn, 'id'>) => string;
  update: (id: string, patch: Partial<ChatTurn>) => void;
  clear: () => void;
}

/** The assistant conversation, kept while drawers open and close (not saved). */
export const useAssistantChat = create<ChatState>()((set, get) => ({
  importId: null,
  turns: [],
  forImport: (importId) => {
    if (get().importId !== importId) set({ importId, turns: [] });
  },
  add: (turn) => {
    const id = crypto.randomUUID();
    set((state) => ({ turns: [...state.turns, { ...turn, id }].slice(-40) }));
    return id;
  },
  update: (id, patch) =>
    set((state) => ({
      turns: state.turns.map((turn) => (turn.id === id ? { ...turn, ...patch } : turn)),
    })),
  clear: () => set({ turns: [] }),
}));
