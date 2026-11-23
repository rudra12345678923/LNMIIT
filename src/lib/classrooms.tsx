"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { Classroom, PostAttachment } from "@/lib/types";

// Classroom store. For now it lives in the browser (localStorage) so the UI
// can be built and demoed without a server. Every mutation goes through the
// functions below, so swapping this for API calls later is a contained change.

export const ALLOWED_DOMAIN = "lnmiit.ac.in";
const EMAIL_RE = /^[a-z0-9._%+-]+@lnmiit\.ac\.in$/i;
export const isInstituteEmail = (e: string) => EMAIL_RE.test(e.trim());

const KEY = "classrooms-v2";
const uid = () => Math.random().toString(36).slice(2, 10);
const DAY = 86_400_000;

function seed(): Classroom[] {
  const now = Date.now();
  const faculty = "faculty.demo@lnmiit.ac.in";
  return [
    {
      id: "se-a",
      name: "Software Engineering",
      section: "B.Tech CSE · Section A",
      courseCode: "CS311",
      owner: faculty,
      createdAt: now - 40 * DAY,
      members: ["23ucs045", "23ucs012", "23ucs077", "23ucs103", "23ucs118"].map((r, i) => ({
        email: `${r}@lnmiit.ac.in`,
        addedAt: now - (40 - i) * DAY,
      })),
      posts: [
        { id: uid(), author: faculty, createdAt: now - 2 * DAY, text: "The SRS for your team project is due on Friday. Use the template on the course drive and include the use-case diagram." },
        { id: uid(), author: faculty, createdAt: now - 9 * DAY, text: "Mid-term syllabus: Units 1 to 3 (process models, requirements, design). Testing is not included." },
      ],
    },
    {
      id: "dsa-b",
      name: "Data Structures and Algorithms",
      section: "B.Tech CSE · Section B",
      courseCode: "CS121",
      owner: faculty,
      createdAt: now - 30 * DAY,
      members: ["23ucs201", "23ucs214", "23ucs230"].map((r, i) => ({ email: `${r}@lnmiit.ac.in`, addedAt: now - (30 - i) * DAY })),
      posts: [
        { id: uid(), author: faculty, createdAt: now - 5 * DAY, text: "Lab 5 on binary search trees is due by next Monday. Submit your code on the course drive." },
      ],
    },
  ];
}

interface Store {
  classrooms: Classroom[];
  ready: boolean;
  create: (c: Pick<Classroom, "name" | "section" | "courseCode" | "owner">) => Classroom;
  addMembers: (id: string, emails: string[]) => void;
  removeMember: (id: string, email: string) => void;
  post: (id: string, author: string, text: string, attachment?: PostAttachment) => void;
  linkCourse: (id: string, code: string) => void;
  remove: (id: string) => void;
}

const Ctx = createContext<Store | null>(null);

export function ClassroomsProvider({ children }: { children: React.ReactNode }) {
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      setClassrooms(raw ? JSON.parse(raw) : seed());
    } catch {
      setClassrooms(seed());
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) try { localStorage.setItem(KEY, JSON.stringify(classrooms)); } catch {}
  }, [classrooms, ready]);

  const update = useCallback((id: string, fn: (c: Classroom) => Classroom) => {
    setClassrooms((list) => list.map((c) => (c.id === id ? fn(c) : c)));
  }, []);

  const store: Store = {
    classrooms,
    ready,
    create: (c) => {
      const room: Classroom = { ...c, id: uid(), members: [], posts: [], createdAt: Date.now() };
      setClassrooms((list) => [room, ...list]);
      return room;
    },
    addMembers: (id, emails) =>
      update(id, (c) => {
        const have = new Set(c.members.map((m) => m.email));
        const fresh = emails.filter((e) => !have.has(e)).map((email) => ({ email, addedAt: Date.now() }));
        return { ...c, members: [...fresh, ...c.members] };
      }),
    removeMember: (id, email) => update(id, (c) => ({ ...c, members: c.members.filter((m) => m.email !== email) })),
    post: (id, author, text, attachment) =>
      update(id, (c) => ({ ...c, posts: [{ id: uid(), author, text, createdAt: Date.now(), ...(attachment ? { attachment } : {}) }, ...c.posts] })),
    linkCourse: (id, code) => update(id, (c) => (c.courseCode ? c : { ...c, courseCode: code })),
    remove: (id) => setClassrooms((list) => list.filter((c) => c.id !== id)),
  };

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useClassrooms() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useClassrooms must be used inside <ClassroomsProvider>");
  return v;
}

/** Split pasted text into emails and sort them into valid / invalid / duplicates. */
export function parseEmails(input: string, existing: string[], owner: string) {
  const all = input.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean);
  const unique = Array.from(new Set(all));
  const have = new Set(existing);
  return {
    valid: unique.filter((e) => isInstituteEmail(e) && !have.has(e) && e !== owner),
    invalid: unique.filter((e) => !isInstituteEmail(e)),
    already: unique.filter((e) => isInstituteEmail(e) && (have.has(e) || e === owner)),
  };
}

export const rollFromEmail = (e: string) => e.split("@")[0];

export function timeAgo(t: number) {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d} d ago`;
  return new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}
