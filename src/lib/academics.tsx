"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { getCif } from "@/lib/knowledge";
import { uid } from "@/lib/user-data";

// Class schedule and study activity. Unlike personal data this is shared:
// a faculty member schedules a class for a classroom and every student in it
// sees it; students log study time and their instructor sees it on the
// progress page. Browser-only for now, like the classroom store.

export type SessionKind = "Lecture" | "Lab" | "Tutorial" | "Quiz";

export interface ClassSession {
  id: string;
  classroomId: string;
  courseCode?: string;
  date: string; // YYYY-MM-DD, local
  start: string; // HH:MM
  minutes: number;
  kind: SessionKind;
  unit?: string;
  topics: string[];
  room?: string;
  note?: string;
  taught: boolean;
  createdBy: string;
}

export interface StudyLog {
  id: string;
  email: string;
  classroomId: string;
  date: string;
  minutes: number;
  topic: string;
  source: "class" | "self" | "practice";
}

interface Store {
  ready: boolean;
  sessions: ClassSession[];
  logs: StudyLog[];
  addSessions: (s: Omit<ClassSession, "id">[]) => void;
  updateSession: (id: string, patch: Partial<ClassSession>) => void;
  removeSession: (id: string) => void;
  logStudy: (l: Omit<StudyLog, "id">) => void;
}

const KEY = "academics-v2";
const Ctx = createContext<Store | null>(null);

// ---- dates (local time, no library) ----
export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const parseYmd = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const startOfWeek = (d: Date) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
export const today = () => ymd(new Date());
export const toMin = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
export const fmtTime = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
export const sessionEnd = (s: ClassSession) => { const t = toMin(s.start) + s.minutes; return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; };

/** Every syllabus topic of a course, in order, with its unit. */
export function syllabusTopics(code?: string) {
  const cif = code ? getCif(code) : undefined;
  return (cif?.units ?? []).flatMap((u) => u.topics.map((t) => ({ unit: u.title, topic: t })));
}

/**
 * Lays the remaining syllabus out over weekly slots: the "plan my semester"
 * automation. Topics already scheduled are skipped; each class takes
 * `perClass` topics from the same unit.
 */
export function planSyllabus(opts: {
  classroomId: string; courseCode: string; from: string; weekdays: number[]; start: string; minutes: number; perClass: number;
  existing: ClassSession[]; by: string; room?: string; maxClasses?: number;
}): Omit<ClassSession, "id">[] {
  const done = new Set(opts.existing.filter((s) => s.classroomId === opts.classroomId).flatMap((s) => s.topics));
  const left = syllabusTopics(opts.courseCode).filter((t) => !done.has(t.topic));
  const groups: { unit: string; topics: string[] }[] = [];
  for (const t of left) {
    const g = groups[groups.length - 1];
    if (g && g.unit === t.unit && g.topics.length < opts.perClass) g.topics.push(t.topic);
    else groups.push({ unit: t.unit, topics: [t.topic] });
  }
  const out: Omit<ClassSession, "id">[] = [];
  let d = parseYmd(opts.from);
  const busy = new Set(opts.existing.filter((s) => s.classroomId === opts.classroomId).map((s) => s.date));
  for (const g of groups.slice(0, opts.maxClasses ?? 200)) {
    let guard = 0;
    while ((!opts.weekdays.includes(d.getDay()) || busy.has(ymd(d))) && guard++ < 400) d = addDays(d, 1);
    out.push({ classroomId: opts.classroomId, courseCode: opts.courseCode, date: ymd(d), start: opts.start, minutes: opts.minutes, kind: "Lecture", unit: g.unit, topics: g.topics, room: opts.room, taught: false, createdBy: opts.by });
    d = addDays(d, 1);
  }
  return out;
}

// ---- demo data, so the calendar and progress pages have something to show ----
function seed(): { sessions: ClassSession[]; logs: StudyLog[] } {
  const by = "faculty.demo@lnmiit.ac.in";
  const monday = addDays(startOfWeek(new Date()), -14);
  const sessions: ClassSession[] = [];
  const plan = (classroomId: string, code: string, days: number[], start: string, minutes: number, kind: SessionKind, per: number, room: string) => {
    const topics = syllabusTopics(code);
    let i = 0;
    for (let d = 0; d < 35; d++) {
      const date = addDays(monday, d);
      if (!days.includes(date.getDay())) continue;
      const chunk = topics.slice(i, i + per);
      if (!chunk.length) break;
      i += per;
      sessions.push({ id: uid(), classroomId, courseCode: code, date: ymd(date), start, minutes, kind, unit: chunk[0].unit, topics: chunk.map((c) => c.topic), room, taught: ymd(date) < today(), createdBy: by });
    }
  };
  plan("se-a", "CS311", [1, 3, 5], "10:00", 50, "Lecture", 2, "LT-3");
  plan("dsa-b", "CS121", [2, 4], "11:00", 50, "Lecture", 2, "LT-1");
  plan("dsa-b", "CS121", [3], "14:00", 120, "Lab", 1, "CP Lab 2");

  // Study logs: most students keep up, one is slipping and one has gone quiet.
  const students: Record<string, string[]> = {
    "se-a": ["23ucs045", "23ucs012", "23ucs077", "23ucs103", "23ucs118"],
    "dsa-b": ["23ucs201", "23ucs214", "23ucs230"],
  };
  const habit: Record<string, number> = { "23ucs045": 0.8, "23ucs012": 0.9, "23ucs077": 0.6, "23ucs103": 0.3, "23ucs118": 0.5, "23ucs201": 0.85, "23ucs214": 0.55, "23ucs230": 0.7 };
  const quietSince: Record<string, number> = { "23ucs118": 9 };
  let r = 7;
  const rand = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  const logs: StudyLog[] = [];
  for (const [room, rolls] of Object.entries(students)) {
    const taught = sessions.filter((s) => s.classroomId === room && s.taught);
    for (const roll of rolls)
      for (let back = 13; back >= 0; back--) {
        if (back < (quietSince[roll] ?? 0)) continue;
        if (rand() > habit[roll]) continue;
        const date = ymd(addDays(new Date(), -back));
        const past = taught.filter((s) => s.date <= date);
        const s = past[past.length - 1 - Math.floor(rand() * Math.min(3, past.length))];
        if (!s) continue;
        logs.push({ id: uid(), email: `${roll}@lnmiit.ac.in`, classroomId: room, date, minutes: 20 + Math.round(rand() * 8) * 10, topic: s.topics[Math.floor(rand() * s.topics.length)], source: rand() > 0.7 ? "practice" : "self" });
      }
  }
  return { sessions, logs };
}

export function AcademicsProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<{ sessions: ClassSession[]; logs: StudyLog[] }>({ sessions: [], logs: [] });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      setData(raw ? JSON.parse(raw) : seed());
    } catch {
      setData(seed());
    }
    setReady(true);
  }, []);
  useEffect(() => {
    if (ready) try { localStorage.setItem(KEY, JSON.stringify(data)); } catch {}
  }, [data, ready]);

  const addSessions = useCallback((s: Omit<ClassSession, "id">[]) => setData((d) => ({ ...d, sessions: [...d.sessions, ...s.map((x) => ({ ...x, id: uid() }))] })), []);
  const updateSession = useCallback((id: string, patch: Partial<ClassSession>) => setData((d) => ({ ...d, sessions: d.sessions.map((s) => (s.id === id ? { ...s, ...patch } : s)) })), []);
  const removeSession = useCallback((id: string) => setData((d) => ({ ...d, sessions: d.sessions.filter((s) => s.id !== id) })), []);
  const logStudy = useCallback((l: Omit<StudyLog, "id">) => setData((d) => ({ ...d, logs: [...d.logs, { ...l, id: uid() }] })), []);

  return <Ctx.Provider value={{ ready, ...data, addSessions, updateSession, removeSession, logStudy }}>{children}</Ctx.Provider>;
}

export function useAcademics() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAcademics must be used inside <AcademicsProvider>");
  return v;
}
