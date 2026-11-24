"use client";

import { createContext, useCallback, useContext, useMemo } from "react";
import { getCif } from "@/lib/knowledge";
import { useClassrooms } from "@/lib/classrooms";
import { addDays, today, ymd } from "@/lib/academics";
import { uid } from "@/lib/user-data";
import { seededRandom, useSharedStore } from "@/lib/shared-store";
import { DEFAULT_SETTINGS, suggestMapping, type Assessment, type Mapping, type MappingNotes, type ObeSettings } from "@/lib/obe";

// Accreditation (NBA / NAAC) data per classroom: CO-PO mapping, assessments
// with question-to-CO tags and marks, and the course exit survey. Shared by
// the faculty member (who edits it) and the students (who fill the survey).

export interface CourseObe {
  classroomId: string;
  mapping: Mapping;
  notes: MappingNotes;
  mappingSource: "suggested" | "claude" | "edited";
  mappingReviewed: boolean;
  settings: ObeSettings;
  /** email -> CO id -> rating 1-5 ("I can do this") */
  survey: Record<string, Record<string, number>>;
  /** Faculty's action plan for COs below target, shown on the report. */
  actions: Record<string, string>;
}

interface Data { courses: Record<string, CourseObe>; assessments: Assessment[] }

interface Store {
  ready: boolean;
  courseFor: (classroomId: string, courseCode?: string) => CourseObe | null;
  assessmentsFor: (classroomId: string) => Assessment[];
  saveCourse: (classroomId: string, courseCode: string | undefined, fn: (c: CourseObe) => CourseObe) => void;
  saveAssessment: (a: Assessment) => void;
  removeAssessment: (id: string) => void;
  rate: (classroomId: string, courseCode: string | undefined, email: string, co: string, v: number) => void;
}

const Ctx = createContext<Store | null>(null);
const KEY = "accreditation-v1";

function blankCourse(classroomId: string, courseCode?: string): CourseObe | null {
  const cif = courseCode ? getCif(courseCode) : undefined;
  if (!cif) return null;
  const { mapping, notes } = suggestMapping(cif);
  return { classroomId, mapping, notes, mappingSource: "suggested", mappingReviewed: false, settings: { ...DEFAULT_SETTINGS }, survey: {}, actions: {} };
}

// Demo marks so the attainment report has something real to show.
function seed(rooms: { id: string; courseCode?: string; members: { email: string }[] }[]): Data {
  const courses: Record<string, CourseObe> = {};
  const assessments: Assessment[] = [];
  const rand = seededRandom(11);
  const skill: Record<string, number> = { "23ucs045": 0.78, "23ucs012": 0.86, "23ucs077": 0.64, "23ucs103": 0.45, "23ucs118": 0.52, "23ucs201": 0.82, "23ucs214": 0.5, "23ucs230": 0.68 };
  for (const room of rooms.filter((r) => r.id === "se-a" || r.id === "dsa-b")) {
    const c = blankCourse(room.id, room.courseCode);
    const cif = room.courseCode ? getCif(room.courseCode) : undefined;
    if (!c || !cif) continue;
    c.mappingReviewed = true;
    const cos = cif.outcomes.map((o) => o.id);
    // CO3 is harder in both courses, so the report shows a gap and an action plan.
    const hard: Record<string, number> = { CO3: -0.18, CO5: -0.06 };
    const plan: { name: string; kind: Assessment["kind"]; back: number; qs: [string, number][] }[] = [
      { name: "Quiz 1", kind: "Quiz", back: 24, qs: [[cos[0], 5], [cos[1], 5]] },
      { name: "Assignment 1", kind: "Assignment", back: 16, qs: [[cos[1], 10], [cos[2], 10]] },
      { name: "Mid-sem exam", kind: "Mid-sem", back: 9, qs: [[cos[0], 6], [cos[1], 8], [cos[2], 8], [cos[2], 8]] },
      { name: "Quiz 2", kind: "Quiz", back: 2, qs: [[cos[3], 5], [cos[4], 5]] },
    ];
    for (const p of plan) {
      const questions = p.qs.filter(([co]) => co).map(([co, max], i) => ({ id: uid(), label: `Q${i + 1}`, max, co }));
      const marks: Assessment["marks"] = {};
      for (const m of room.members) {
        const k = skill[m.email.split("@")[0]] ?? 0.65;
        marks[m.email] = {};
        for (const q of questions) {
          const p01 = Math.max(0, Math.min(1, k + (hard[q.co] ?? 0) + (rand() - 0.5) * 0.3));
          marks[m.email][q.id] = Math.round(p01 * q.max * 2) / 2;
        }
      }
      assessments.push({ id: uid(), classroomId: room.id, name: p.name, kind: p.kind, date: ymd(addDays(new Date(), -p.back)), questions, marks });
    }
    for (const m of room.members.slice(0, -1)) {
      c.survey[m.email] = Object.fromEntries(cos.map((co) => [co, Math.max(1, Math.min(5, Math.round(3 + (skill[m.email.split("@")[0]] ?? 0.6) * 2 - (hard[co] ? 1 : 0) + (rand() - 0.5))))]));
    }
    courses[room.id] = c;
  }
  return { courses, assessments };
}

export function AccreditationProvider({ children }: { children: React.ReactNode }) {
  const { classrooms, ready: roomsReady } = useClassrooms();
  const [data, setData] = useSharedStore<Data>(KEY, () => seed(classrooms), roomsReady);

  const courseFor = useCallback((id: string, code?: string) => data?.courses[id] ?? blankCourse(id, code), [data]);
  const assessmentsFor = useCallback((id: string) => (data?.assessments ?? []).filter((a) => a.classroomId === id).sort((a, b) => a.date.localeCompare(b.date)), [data]);

  const saveCourse = useCallback((id: string, code: string | undefined, fn: (c: CourseObe) => CourseObe) =>
    setData((d) => {
      const cur = d.courses[id] ?? blankCourse(id, code);
      return cur ? { ...d, courses: { ...d.courses, [id]: fn(cur) } } : d;
    }), [setData]);
  const saveAssessment = useCallback((a: Assessment) =>
    setData((d) => ({ ...d, assessments: d.assessments.some((x) => x.id === a.id) ? d.assessments.map((x) => (x.id === a.id ? a : x)) : [...d.assessments, a] })), [setData]);
  const removeAssessment = useCallback((id: string) => setData((d) => ({ ...d, assessments: d.assessments.filter((a) => a.id !== id) })), [setData]);
  const rate = useCallback((id: string, code: string | undefined, email: string, co: string, v: number) =>
    saveCourse(id, code, (c) => ({ ...c, survey: { ...c.survey, [email]: { ...c.survey[email], [co]: v } } })), [saveCourse]);

  const value = useMemo(() => ({ ready: !!data, courseFor, assessmentsFor, saveCourse, saveAssessment, removeAssessment, rate }), [data, courseFor, assessmentsFor, saveCourse, saveAssessment, removeAssessment, rate]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAccreditation() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAccreditation must be used inside <AccreditationProvider>");
  return v;
}

export const blankAssessment = (classroomId: string, cos: string[]): Assessment => ({
  id: uid(), classroomId, name: "", kind: "Quiz", date: today(),
  questions: cos.slice(0, 2).map((co, i) => ({ id: uid(), label: `Q${i + 1}`, max: 5, co })), marks: {},
});
