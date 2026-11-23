"use client";

import { useApp } from "@/components/providers";
import { uid, useUserState } from "@/lib/user-data";

// A workspace keeps one subject's work together: notes, tasks, links and
// anything saved from the teaching studio or the placement assistant.
// Workspaces are personal: each person only ever sees their own.

export interface SavedItem { id: string; kind: "questions" | "placement" | "note"; title: string; body: string; createdAt: number }
export interface Workspace {
  id: string;
  name: string;
  courseCode?: string;
  color: string;
  createdAt: number;
  notes: string;
  tasks: { id: string; text: string; done: boolean; due?: string }[];
  links: { id: string; title: string; url: string }[];
  items: SavedItem[];
}

export const COLORS = ["#1b9ad8", "#f26a35", "#10b981", "#8b5cf6", "#e11d74", "#0f766e"];

const blank = (p: Partial<Workspace> & { name: string }): Workspace => ({
  id: uid(), color: COLORS[0], createdAt: Date.now(), notes: "", tasks: [], links: [], items: [], ...p,
});

export function useWorkspaces() {
  const { role } = useApp();
  const [list, setList, ready] = useUserState<Workspace[]>("workspaces", () =>
    role === "faculty"
      ? [
          blank({ name: "Software Engineering · Sec A", courseCode: "CS311", color: COLORS[0], notes: "Mid-term covers units 1 to 3.\nRemember to share the SRS template before Friday.", tasks: [{ id: uid(), text: "Set quiz 2 questions", done: false }, { id: uid(), text: "Upload lecture 14 slides", done: true }] }),
          blank({ name: "Placement prep 2026", color: COLORS[1], notes: "Collect last year's OA papers from the placement cell." }),
        ]
      : [
          blank({ name: "Software Engineering", courseCode: "CS311", color: COLORS[0], tasks: [{ id: uid(), text: "Finish SRS draft", done: false }, { id: uid(), text: "Revise cyclomatic complexity", done: false }], links: [{ id: uid(), title: "NPTEL Software Engineering", url: "https://nptel.ac.in" }] }),
          blank({ name: "Data Structures", courseCode: "CS121", color: COLORS[2], notes: "AVL rotations: LL, RR, LR, RL. Practise on paper." }),
        ],
  );

  const update = (id: string, fn: (w: Workspace) => Workspace) => setList((l) => l.map((w) => (w.id === id ? fn(w) : w)));
  return {
    workspaces: list,
    ready,
    create: (p: Partial<Workspace> & { name: string }) => { const w = blank(p); setList((l) => [w, ...l]); return w; },
    update,
    remove: (id: string) => setList((l) => l.filter((w) => w.id !== id)),
    saveItem: (id: string, item: Omit<SavedItem, "id" | "createdAt">) =>
      update(id, (w) => ({ ...w, items: [{ ...item, id: uid(), createdAt: Date.now() }, ...w.items] })),
  };
}
