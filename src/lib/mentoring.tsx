"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/providers";
import { FACULTY, getFaculty, matchFaculty } from "@/lib/faculty";
import { uid } from "@/lib/user-data";

// Mentoring: a student tells the platform what they are interested in, picks
// faculty whose research fits, and sends an interest request. The faculty
// member is notified, accepts, and then the two share files, notes and tasks
// and the faculty member can follow the student's progress.
//
// Shared between people (like classrooms), so it is one store, not per-user
// data. Browser-only until there is a backend: on one computer it already
// shows the full flow between a student and a faculty account.

export type RequestStatus = "pending" | "accepted" | "declined";

export interface MentorRequest {
  id: string;
  studentEmail: string;
  facultyId: string;
  interest: string;
  message: string;
  status: RequestStatus;
  createdAt: number;
  respondedAt?: number;
  reply?: string;
}

export type ItemKind = "note" | "file" | "link" | "task" | "update";
export interface ConnectionItem {
  id: string;
  requestId: string;
  by: "student" | "faculty";
  kind: ItemKind;
  title: string;
  body: string; // note text, url, or task details
  file?: { name: string; size: number; type: string; dataUrl: string };
  due?: string; // tasks, YYYY-MM-DD
  done?: boolean;
  createdAt: number;
}

export interface Notification {
  id: string;
  to: string; // a student email, or "fac:<facultyId>"
  text: string;
  href: string;
  createdAt: number;
  read: boolean;
}

interface Data {
  requests: MentorRequest[];
  items: ConnectionItem[];
  notifications: Notification[];
  /** Which directory entry a faculty account is (email -> faculty id). */
  claims: Record<string, string>;
}

const KEY = "mentoring-v1";
const DAY = 86_400_000;

function seed(): Data {
  // A believable starting point: one faculty member working in machine
  // learning already has a pending request and one mentee.
  const f = matchFaculty("machine learning", 1)[0]?.faculty ?? FACULTY[0];
  const now = Date.now();
  const accepted: MentorRequest = {
    id: uid(), studentEmail: "23ucs077@lnmiit.ac.in", facultyId: f.id, interest: "Machine learning",
    message: "I have finished Andrew Ng's ML course and want to work on a small research project in deep learning.",
    status: "accepted", createdAt: now - 12 * DAY, respondedAt: now - 11 * DAY, reply: "Happy to guide you. Start with the reading list I am sharing.",
  };
  return {
    requests: [
      { id: uid(), studentEmail: "23ucs012@lnmiit.ac.in", facultyId: f.id, interest: "Machine learning", message: "I'd like to learn how to read and reproduce ML papers. Could you mentor me this semester?", status: "pending", createdAt: now - 1 * DAY },
      accepted,
    ],
    items: [
      { id: uid(), requestId: accepted.id, by: "faculty", kind: "link", title: "Dive into Deep Learning (free book)", body: "https://d2l.ai", createdAt: now - 11 * DAY },
      { id: uid(), requestId: accepted.id, by: "faculty", kind: "task", title: "Implement logistic regression from scratch in NumPy", body: "Plot the loss curve and compare with scikit-learn.", due: ymdOf(now - 4 * DAY), done: true, createdAt: now - 11 * DAY },
      { id: uid(), requestId: accepted.id, by: "student", kind: "update", title: "Week 1", body: "Logistic regression done, accuracy matches sklearn within 0.5%. Reading chapter 3 of D2L.", createdAt: now - 5 * DAY },
      { id: uid(), requestId: accepted.id, by: "faculty", kind: "task", title: "Train a small CNN on CIFAR-10", body: "Target 70% test accuracy. Note what helped.", due: ymdOf(now + 5 * DAY), done: false, createdAt: now - 4 * DAY },
    ],
    notifications: [
      { id: uid(), to: `fac:${f.id}`, text: "23UCS012 is interested in Machine learning and asked you to mentor them.", href: "/mentoring", createdAt: now - 1 * DAY, read: false },
    ],
    claims: {},
  };
}
function ymdOf(t: number) {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const roll = (email: string) => email.split("@")[0].toUpperCase();

interface Store extends Data {
  ready: boolean;
  sendInterest: (studentEmail: string, facultyId: string, interest: string, message: string) => MentorRequest | null;
  respond: (id: string, status: "accepted" | "declined", reply?: string) => void;
  withdraw: (id: string) => void;
  addItem: (item: Omit<ConnectionItem, "id" | "createdAt">) => void;
  toggleTask: (itemId: string) => void;
  removeItem: (itemId: string) => void;
  claim: (email: string, facultyId: string | null) => void;
  markRead: (ids: string[]) => void;
}

const Ctx = createContext<Store | null>(null);

export function MentoringProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<Data>({ requests: [], items: [], notifications: [], claims: {} });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      setData(raw ? JSON.parse(raw) : seed());
    } catch {
      setData(seed());
    }
    setReady(true);
    // Another tab (say, the faculty account in a second window) changed the data.
    const onStorage = (e: StorageEvent) => { if (e.key === KEY && e.newValue) try { setData(JSON.parse(e.newValue)); } catch {} };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch {}
  }, [data, ready]);

  const notify = (d: Data, to: string, text: string, href: string): Data => ({
    ...d, notifications: [{ id: uid(), to, text, href, createdAt: Date.now(), read: false }, ...d.notifications].slice(0, 300),
  });

  const sendInterest = useCallback((studentEmail: string, facultyId: string, interest: string, message: string) => {
    const f = getFaculty(facultyId);
    if (!f) return null;
    const r: MentorRequest = { id: uid(), studentEmail, facultyId, interest: interest.trim(), message: message.trim(), status: "pending", createdAt: Date.now() };
    setData((d) => {
      if (d.requests.some((x) => x.studentEmail === studentEmail && x.facultyId === facultyId && x.status !== "declined")) return d;
      return notify({ ...d, requests: [r, ...d.requests] }, `fac:${facultyId}`, `${roll(studentEmail)} is interested in ${r.interest} and asked you to mentor them.`, "/mentoring");
    });
    return r;
  }, []);

  const respond = useCallback((id: string, status: "accepted" | "declined", reply?: string) => setData((d) => {
    const r = d.requests.find((x) => x.id === id);
    if (!r) return d;
    const f = getFaculty(r.facultyId);
    const next = { ...d, requests: d.requests.map((x) => (x.id === id ? { ...x, status, reply: reply?.trim() || undefined, respondedAt: Date.now() } : x)) };
    return notify(next, r.studentEmail,
      status === "accepted" ? `${f?.name} accepted your mentoring request for ${r.interest}.` : `${f?.name} can't take on your request for ${r.interest} right now.`,
      status === "accepted" ? `/mentoring/${id}` : "/mentors");
  }), []);

  const withdraw = useCallback((id: string) => setData((d) => ({ ...d, requests: d.requests.filter((x) => x.id !== id || x.status !== "pending") })), []);

  const addItem = useCallback((item: Omit<ConnectionItem, "id" | "createdAt">) => setData((d) => {
    const r = d.requests.find((x) => x.id === item.requestId);
    if (!r) return d;
    const next = { ...d, items: [...d.items, { ...item, id: uid(), createdAt: Date.now() }] };
    const f = getFaculty(r.facultyId);
    const what = item.kind === "task" ? "a task" : item.kind === "file" ? "a file" : item.kind === "link" ? "a link" : item.kind === "update" ? "a progress update" : "a note";
    return item.by === "faculty"
      ? notify(next, r.studentEmail, `${f?.name} shared ${what}: ${item.title}`, `/mentoring/${r.id}`)
      : notify(next, `fac:${r.facultyId}`, `${roll(r.studentEmail)} posted ${what}: ${item.title}`, `/mentoring/${r.id}`);
  }), []);

  const toggleTask = useCallback((itemId: string) => setData((d) => {
    const it = d.items.find((x) => x.id === itemId);
    if (!it) return d;
    const next = { ...d, items: d.items.map((x) => (x.id === itemId ? { ...x, done: !x.done } : x)) };
    const r = d.requests.find((x) => x.id === it.requestId);
    return !it.done && r ? notify(next, `fac:${r.facultyId}`, `${roll(r.studentEmail)} finished: ${it.title}`, `/mentoring/${r.id}`) : next;
  }), []);

  const removeItem = useCallback((itemId: string) => setData((d) => ({ ...d, items: d.items.filter((x) => x.id !== itemId) })), []);
  const claim = useCallback((email: string, facultyId: string | null) => setData((d) => {
    const claims = { ...d.claims };
    if (facultyId) claims[email] = facultyId; else delete claims[email];
    return { ...d, claims };
  }), []);
  const markRead = useCallback((ids: string[]) => setData((d) => ({ ...d, notifications: d.notifications.map((n) => (ids.includes(n.id) ? { ...n, read: true } : n)) })), []);

  return (
    <Ctx.Provider value={{ ready, ...data, sendInterest, respond, withdraw, addItem, toggleTask, removeItem, claim, markRead }}>
      {children}
    </Ctx.Provider>
  );
}

export function useMentoring() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useMentoring must be used inside <MentoringProvider>");
  return v;
}

/** The signed-in person's side of mentoring: their faculty profile, requests and notifications. */
export function useMyMentoring() {
  const { role, email } = useApp();
  const m = useMentoring();
  const facultyId = role === "faculty" ? m.claims[email] : undefined;
  return useMemo(() => {
    const me = role === "faculty" ? (facultyId ? `fac:${facultyId}` : null) : email;
    const requests = role === "faculty" ? m.requests.filter((r) => r.facultyId === facultyId) : m.requests.filter((r) => r.studentEmail === email);
    const notifications = me ? m.notifications.filter((n) => n.to === me) : [];
    return { role, email, facultyId, faculty: facultyId ? getFaculty(facultyId) : undefined, requests, notifications, unread: notifications.filter((n) => !n.read).length };
  }, [role, email, facultyId, m.requests, m.notifications]);
}
