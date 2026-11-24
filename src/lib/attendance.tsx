"use client";

import { createContext, useCallback, useContext, useMemo } from "react";
import { useClassrooms } from "@/lib/classrooms";
import { today, useAcademics } from "@/lib/academics";
import { uid } from "@/lib/user-data";
import { seededRandom, useSharedStore } from "@/lib/shared-store";

// Attendance by rotating QR code. The faculty member opens attendance for a
// class; the screen shows a QR code (and a 6-letter code) that changes every
// few seconds, so a photo sent to a friend outside the room stops working
// almost at once. Students scan it with their phone or type the code.
//
// Until sign-in and a database are added this lives in the browser, so the
// code check is a demo of the flow rather than real security: the server will
// hold the secret and verify tokens.

export const SLOT_MS = 15_000;
export const MIN_ATTENDANCE = 75;
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export type Via = "qr" | "code" | "manual";
export interface AttendanceRecord {
  id: string;
  classroomId: string;
  sessionId?: string;
  date: string;
  start: string;
  label: string;
  present: Record<string, { at: number; via: Via }>;
  open: boolean;
  secret: string;
  openedAt: number;
  closedAt?: number;
  by: string;
}

/** A short message from a faculty member to a student, e.g. after an early-warning flag. */
export interface Nudge { id: string; to: string; from: string; classroomId: string; text: string; createdAt: number; read: boolean }

interface Data { records: AttendanceRecord[]; nudges: Nudge[] }

export const slotAt = (t = Date.now()) => Math.floor(t / SLOT_MS);
export function tokenFor(secret: string, slot: number) {
  // FNV-1a over secret + slot, written in an unambiguous alphabet.
  let h = 0x811c9dc5;
  for (const ch of `${secret}:${slot}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  let out = "";
  for (let i = 0; i < 6; i++) { h = Math.imul(h ^ (i + 1), 0x01000193) >>> 0; out += ALPHABET[h % ALPHABET.length]; }
  return out;
}
const validToken = (secret: string, token: string) => {
  const s = slotAt();
  const t = token.trim().toUpperCase();
  return t === tokenFor(secret, s) || t === tokenFor(secret, s - 1);
};

export type CheckInResult = { ok: true; record: AttendanceRecord; already: boolean } | { ok: false; reason: string };

interface Store {
  ready: boolean;
  records: AttendanceRecord[];
  nudges: Nudge[];
  open: (r: Pick<AttendanceRecord, "classroomId" | "sessionId" | "date" | "start" | "label" | "by">) => AttendanceRecord;
  close: (id: string) => void;
  reopen: (id: string) => void;
  remove: (id: string) => void;
  setPresent: (id: string, email: string, present: boolean) => void;
  checkIn: (email: string, opts: { recordId?: string; token: string }) => CheckInResult;
  nudge: (n: Omit<Nudge, "id" | "createdAt" | "read">) => void;
  readNudges: (ids: string[]) => void;
}

const Ctx = createContext<Store | null>(null);
const KEY = "attendance-v1";

export function AttendanceProvider({ children }: { children: React.ReactNode }) {
  const { classrooms, ready: roomsReady } = useClassrooms();
  const { sessions, ready: acadReady } = useAcademics();

  const seed = (): Data => {
    // Past classes of the demo classrooms, with realistic attendance habits:
    // one student is under 75% and one stopped coming nine days ago.
    const rand = seededRandom(5);
    const habit: Record<string, number> = { "23ucs045": 0.92, "23ucs012": 0.96, "23ucs077": 0.86, "23ucs103": 0.66, "23ucs118": 0.8, "23ucs201": 0.92, "23ucs214": 0.62, "23ucs230": 0.84 };
    const goneSince: Record<string, number> = { "23ucs118": 9 };
    const records: AttendanceRecord[] = [];
    for (const s of sessions.filter((x) => x.taught).sort((a, b) => a.date.localeCompare(b.date))) {
      const room = classrooms.find((c) => c.id === s.classroomId);
      if (!room) continue;
      const days = Math.round((Date.parse(today()) - Date.parse(s.date)) / 86_400_000);
      const present: AttendanceRecord["present"] = {};
      for (const m of room.members) {
        const roll = m.email.split("@")[0];
        if (goneSince[roll] && days < goneSince[roll]) continue;
        if (rand() < (habit[roll] ?? 0.85)) present[m.email] = { at: Date.parse(`${s.date}T${s.start}:00`) + Math.round(rand() * 240_000), via: rand() > 0.15 ? "qr" : "code" };
      }
      records.push({ id: uid(), classroomId: s.classroomId, sessionId: s.id, date: s.date, start: s.start, label: `${s.kind}${s.unit ? ` · ${s.unit}` : ""}`, present, open: false, secret: uid(), openedAt: Date.parse(`${s.date}T${s.start}:00`), closedAt: Date.parse(`${s.date}T${s.start}:00`) + 600_000, by: room.owner });
    }
    return { records, nudges: [] };
  };

  const [data, setData] = useSharedStore<Data>(KEY, seed, roomsReady && acadReady);

  const open = useCallback<Store["open"]>((r) => {
    const rec: AttendanceRecord = { ...r, id: uid(), present: {}, open: true, secret: uid() + uid(), openedAt: Date.now() };
    setData((d) => ({ ...d, records: [...d.records.map((x) => (x.open && x.classroomId === r.classroomId ? { ...x, open: false, closedAt: Date.now() } : x)), rec] }));
    return rec;
  }, [setData]);
  const patch = useCallback((id: string, fn: (r: AttendanceRecord) => AttendanceRecord) => setData((d) => ({ ...d, records: d.records.map((r) => (r.id === id ? fn(r) : r)) })), [setData]);
  const close = useCallback((id: string) => patch(id, (r) => ({ ...r, open: false, closedAt: Date.now() })), [patch]);
  const reopen = useCallback((id: string) => patch(id, (r) => ({ ...r, open: true, closedAt: undefined })), [patch]);
  const remove = useCallback((id: string) => setData((d) => ({ ...d, records: d.records.filter((r) => r.id !== id) })), [setData]);
  const setPresent = useCallback((id: string, email: string, on: boolean) => patch(id, (r) => {
    const present = { ...r.present };
    if (on) present[email] = { at: Date.now(), via: "manual" }; else delete present[email];
    return { ...r, present };
  }), [patch]);

  const checkIn = useCallback<Store["checkIn"]>((email, { recordId, token }) => {
    if (!data) return { ok: false, reason: "Still loading. Try again in a moment." };
    const mine = new Set(classrooms.filter((c) => c.members.some((m) => m.email === email)).map((c) => c.id));
    const candidates = data.records.filter((r) => (recordId ? r.id === recordId : r.open && mine.has(r.classroomId)));
    if (recordId && !candidates.length) return { ok: false, reason: "This attendance link is not valid." };
    const rec = candidates.find((r) => validToken(r.secret, token));
    if (!rec) return { ok: false, reason: recordId ? "This code has expired. Scan the code on the screen again." : "That code does not match an open class. Check the code on the screen and try again." };
    if (!rec.open) return { ok: false, reason: "Attendance for this class is closed. Ask your instructor." };
    if (!mine.has(rec.classroomId)) return { ok: false, reason: "You are not in this classroom. Ask your instructor to add your LNMIIT email." };
    const already = !!rec.present[email];
    if (!already) patch(rec.id, (r) => ({ ...r, present: { ...r.present, [email]: { at: Date.now(), via: recordId ? "qr" : "code" } } }));
    return { ok: true, record: rec, already };
  }, [data, classrooms, patch]);

  const nudge = useCallback((n: Omit<Nudge, "id" | "createdAt" | "read">) => setData((d) => ({ ...d, nudges: [{ ...n, id: uid(), createdAt: Date.now(), read: false }, ...d.nudges] })), [setData]);
  const readNudges = useCallback((ids: string[]) => setData((d) => ({ ...d, nudges: d.nudges.map((n) => (ids.includes(n.id) ? { ...n, read: true } : n)) })), [setData]);

  const value = useMemo<Store>(() => ({ ready: !!data, records: data?.records ?? [], nudges: data?.nudges ?? [], open, close, reopen, remove, setPresent, checkIn, nudge, readNudges }),
    [data, open, close, reopen, remove, setPresent, checkIn, nudge, readNudges]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAttendance() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAttendance must be used inside <AttendanceProvider>");
  return v;
}

/** Per-student attendance in one classroom, over closed and open records. */
export function attendanceFor(records: AttendanceRecord[], classroomId: string, email: string) {
  const held = records.filter((r) => r.classroomId === classroomId);
  const attended = held.filter((r) => r.present[email]).length;
  return { held: held.length, attended, pct: held.length ? (attended / held.length) * 100 : null };
}

/** How many more classes in a row a student must attend to reach the minimum. */
export function classesToRecover(held: number, attended: number, min = MIN_ATTENDANCE) {
  if (!held || (attended / held) * 100 >= min) return 0;
  return Math.ceil((min * held - 100 * attended) / (100 - min));
}
