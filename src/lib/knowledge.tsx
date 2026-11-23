"use client";

import { createContext, useCallback, useContext, useState } from "react";
import type { CIF } from "@/lib/types";
import type { ClassroomRef, KnowledgeGraph } from "@/lib/graph-types";

// The app's view of the OKF knowledge graph. The server reads the bundle in
// knowledge/ and hands it to this provider; everything that used the static
// sample list now reads from here, so a CIF shared in a classroom shows up in
// chat, the catalogue and the course pages straight away.

export interface Knowledge {
  courses: CIF[];
  classrooms: ClassroomRef[];
  graph: KnowledgeGraph;
}

// Plain-function access for the chat engine and search (non-React code).
const catalog: Knowledge = { courses: [], classrooms: [], graph: { title: "", okfVersion: "0.3", nodes: [], edges: [], issues: [], log: [] } };
export const setCatalog = (k: Knowledge) => void Object.assign(catalog, k);
export const allCourses = () => catalog.courses;
export const knowledgeGraph = () => catalog.graph;
export const getCif = (code: string) => catalog.courses.find((c) => c.code.toLowerCase() === code.toLowerCase());

interface Ctx extends Knowledge {
  setKnowledge: (k: Knowledge) => void;
  refresh: () => Promise<void>;
}
const KnowledgeCtx = createContext<Ctx | null>(null);

export function KnowledgeProvider({ initial, children }: { initial: Knowledge; children: React.ReactNode }) {
  const [k, setK] = useState<Knowledge>(initial);
  Object.assign(catalog, k);
  const setKnowledge = useCallback((next: Knowledge) => { Object.assign(catalog, next); setK(next); }, []);
  const refresh = useCallback(async () => {
    const r = await fetch("/api/knowledge", { cache: "no-store" });
    if (r.ok) setKnowledge(await r.json());
  }, [setKnowledge]);
  return <KnowledgeCtx.Provider value={{ ...k, setKnowledge, refresh }}>{children}</KnowledgeCtx.Provider>;
}

export function useKnowledge() {
  const v = useContext(KnowledgeCtx);
  if (!v) throw new Error("useKnowledge must be used inside <KnowledgeProvider>");
  return v;
}
export const useCourses = () => useKnowledge().courses;
