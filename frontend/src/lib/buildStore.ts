import { create } from "zustand";
import type { AgentEvent, ProjectFile } from "@/types";

interface BuildState {
  events: AgentEvent[];
  files: ProjectFile[];
  activeFile: string | null;
  currentAgent: string | null;
  addEvent: (event: unknown) => void;
  setFiles: (files: ProjectFile[]) => void;
  setActiveFile: (path: string | null) => void;
  clearEvents: () => void;
}

export const useBuildStore = create<BuildState>((set) => ({
  events: [],
  files: [],
  activeFile: null,
  currentAgent: null,

  addEvent: (raw) => {
    const event = raw as AgentEvent;
    set((state) => ({
      events: [...state.events, { ...event, id: crypto.randomUUID() }],
      currentAgent: event.agent || state.currentAgent,
    }));
  },

  setFiles: (files) =>
    set((state) => {
      const map = new Map(state.files.map((f) => [f.path, f]));
      files.forEach((f) => map.set(f.path, f));
      return { files: Array.from(map.values()) };
    }),

  setActiveFile: (path) => set({ activeFile: path }),
  clearEvents: () => set({ events: [], currentAgent: null }),
}));
