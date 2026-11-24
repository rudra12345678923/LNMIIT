"use client";

import clsx from "clsx";
import { CheckCircle2, Download, Maximize2, Minimize2, QrCode, Square, XCircle } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/providers";
import { useViewer } from "@/lib/viewer";
import { fmtTime, parseYmd, today, useAcademics } from "@/lib/academics";
import { rollFromEmail, useClassrooms } from "@/lib/classrooms";
import { MIN_ATTENDANCE, SLOT_MS, attendanceFor, classesToRecover, slotAt, tokenFor, useAttendance, type AttendanceRecord, type CheckInResult } from "@/lib/attendance";
import { Button, Chip, Empty, Page, Stat, Tabs, inputCls } from "@/components/ui";
import { NudgeBanner } from "@/components/early-warning";
import type { Classroom } from "@/lib/types";

// Attendance. Faculty open attendance for a class and project a QR code that
// changes every 15 seconds; students scan it or type the code. Students see
// their own attendance and how many classes they need to get back to 75%.

const shortDate = (s: string) => parseYmd(s).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export function AttendancePage() {
  const { role } = useApp();
  return role === "faculty" ? <FacultyAttendance /> : <StudentAttendance />;
}

// ---------------- faculty ----------------

function FacultyAttendance() {
  const { email } = useViewer();
  const { classrooms } = useClassrooms();
  const { records, ready } = useAttendance();
  const rooms = classrooms.filter((c) => c.owner === email);
  const [tab, setTab] = useState<"take" | "register">("take");
  const live = records.find((r) => r.open && rooms.some((c) => c.id === r.classroomId));

  if (!ready) return <Page title="Attendance"><div className="h-40" /></Page>;
  if (!rooms.length) return <Page title="Attendance" eyebrow="Teaching"><Empty title="No classrooms yet">Create a classroom and add students to take attendance.</Empty></Page>;
  return (
    <Page wide eyebrow="Teaching" title="Attendance"
      subtitle="Project a QR code that changes every 15 seconds. Students scan it or type the code, so a photo sent to a friend outside the room stops working almost at once."
      action={<Tabs value={tab} onChange={setTab} items={[{ id: "take", label: live ? "Live now" : "Take attendance" }, { id: "register", label: "Register" }]} />}>
      {tab === "take" ? (live ? <LivePanel record={live} room={rooms.find((r) => r.id === live.classroomId)!} /> : <StartPanel rooms={rooms} />) : <Register rooms={rooms} />}
    </Page>
  );
}

function StartPanel({ rooms }: { rooms: Classroom[] }) {
  const { email } = useViewer();
  const { sessions } = useAcademics();
  const { open, records } = useAttendance();
  const ids = new Set(rooms.map((r) => r.id));
  const todays = sessions.filter((s) => s.date === today() && ids.has(s.classroomId)).sort((a, b) => a.start.localeCompare(b.start));
  const [roomId, setRoomId] = useState(rooms[0].id);
  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <section className="card p-5">
        <h2 className="text-[15px] font-semibold text-ink">Today&apos;s classes</h2>
        {todays.length ? (
          <ul className="mt-3 divide-y divide-line">
            {todays.map((s) => {
              const room = rooms.find((r) => r.id === s.classroomId)!;
              const done = records.find((r) => r.sessionId === s.id);
              return (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-[14px] font-medium text-ink">{room.name} <span className="font-normal text-muted">· {s.kind}</span></p>
                    <p className="text-[12.5px] text-muted">{fmtTime(s.start)} · {s.room ?? "Room TBA"} · {s.topics.slice(0, 2).join(", ")}</p>
                  </div>
                  {done
                    ? <Chip tone="green">{Object.keys(done.present).length}/{room.members.length} present</Chip>
                    : <Button size="sm" onClick={() => open({ classroomId: room.id, sessionId: s.id, date: s.date, start: s.start, label: `${s.kind}${s.unit ? ` · ${s.unit}` : ""}`, by: email })}><QrCode className="size-4" /> Take attendance</Button>}
                </li>
              );
            })}
          </ul>
        ) : <p className="mt-2 text-[13.5px] text-ink-2">No classes on your calendar today. Start attendance for any classroom on the right.</p>}
      </section>
      <section className="card p-5">
        <h2 className="text-[15px] font-semibold text-ink">Another class</h2>
        <p className="mt-1 text-[12.5px] text-muted">An extra lecture, a lab or a make-up class.</p>
        <select value={roomId} onChange={(e) => setRoomId(e.target.value)} className={clsx(inputCls, "mt-3")}>
          {rooms.map((r) => <option key={r.id} value={r.id}>{r.name} · {r.section}</option>)}
        </select>
        <Button className="mt-3 w-full" onClick={() => open({ classroomId: roomId, date: today(), start: hhmm, label: "Extra class", by: email })}><QrCode className="size-4" /> Start attendance</Button>
      </section>
    </div>
  );
}

function useNow(ms: number) {
  const [t, setT] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setT(Date.now()), ms); return () => clearInterval(id); }, [ms]);
  return t;
}

function LivePanel({ record, room }: { record: AttendanceRecord; room: Classroom }) {
  const { close, setPresent } = useAttendance();
  const now = useNow(250);
  const slot = slotAt(now);
  const token = tokenFor(record.secret, slot);
  const left = SLOT_MS - (now % SLOT_MS);
  const [qr, setQr] = useState("");
  const [full, setFull] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const url = typeof window === "undefined" ? "" : `${window.location.origin}/attendance/check-in?r=${record.id}&t=${token}`;

  useEffect(() => {
    if (!url) return;
    QRCode.toDataURL(url, { margin: 1, width: 560, errorCorrectionLevel: "M", color: { dark: "#0b2a3d", light: "#ffffff" } }).then(setQr).catch(() => setQr(""));
  }, [url]);
  useEffect(() => {
    const onFs = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const present = Object.keys(record.present).length;
  const roster = [...room.members].sort((a, b) => Number(!!record.present[b.email]) - Number(!!record.present[a.email]) || a.email.localeCompare(b.email));

  return (
    <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
      <section ref={box} className={clsx("card flex flex-col items-center p-6", full && "!rounded-none justify-center bg-white")}>
        <div className="flex w-full items-center justify-between gap-3">
          <div>
            <p className="text-[15px] font-semibold text-ink">{room.name}</p>
            <p className="text-[12.5px] text-muted">{record.label} · {shortDate(record.date)}</p>
          </div>
          <Button size="sm" variant="ghost" onClick={() => (full ? document.exitFullscreen() : box.current?.requestFullscreen())}>
            {full ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />} {full ? "Exit" : "Project"}
          </Button>
        </div>
        <div className={clsx("relative mt-4 aspect-square w-full rounded-2xl bg-white p-3 ring-1 ring-line", full ? "max-w-[min(70vh,640px)]" : "max-w-[340px]")}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {qr && <img src={qr} alt="Attendance QR code" className="size-full [image-rendering:pixelated]" />}
        </div>
        <p className={clsx("mt-4 font-mono font-semibold tracking-[0.3em] text-ink", full ? "text-[56px]" : "text-[34px]")}>{token}</p>
        <div className="mt-2 h-1.5 w-full max-w-[340px] overflow-hidden rounded-full bg-sunken">
          <div className="h-full rounded-full bg-orange transition-[width] duration-200 ease-linear" style={{ width: `${(left / SLOT_MS) * 100}%` }} />
        </div>
        <p className="mt-2 text-[12.5px] text-muted">New code in {Math.ceil(left / 1000)} s · students open <span className="font-medium text-ink-2">Attendance</span> and scan or type it</p>
      </section>

      <section className="card flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <div>
            <p className="font-display text-[28px] font-semibold leading-none tracking-[-0.02em] text-ink">{present}<span className="text-[18px] text-muted">/{room.members.length}</span></p>
            <p className="mt-1 text-[12.5px] text-muted">checked in · updates live</p>
          </div>
          <Button variant="secondary" onClick={() => close(record.id)}><Square className="size-3.5 fill-current" /> Close attendance</Button>
        </div>
        <ul className="max-h-[460px] flex-1 overflow-y-auto">
          {roster.map((m) => {
            const p = record.present[m.email];
            return (
              <li key={m.email} className="flex items-center justify-between gap-3 border-b border-line px-5 py-2.5 last:border-0">
                <span className="font-mono text-[13px] uppercase text-ink">{rollFromEmail(m.email)}</span>
                <span className="flex items-center gap-2">
                  {p && <span className="text-[11.5px] text-muted">{p.via === "qr" ? "QR" : p.via === "code" ? "code" : "marked by you"} · {new Date(p.at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</span>}
                  <button onClick={() => setPresent(record.id, m.email, !p)} title={p ? "Mark absent" : "Mark present"}
                    className={clsx("h-7 rounded-lg px-2.5 text-[12px] font-medium", p ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-sunken text-muted hover:text-ink")}>
                    {p ? "Present" : "Absent"}
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function Register({ rooms }: { rooms: Classroom[] }) {
  const { records } = useAttendance();
  const [roomId, setRoomId] = useState(rooms[0].id);
  const room = rooms.find((r) => r.id === roomId) ?? rooms[0];
  const held = records.filter((r) => r.classroomId === room.id).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const cols = held.slice(-14);
  const rows = room.members.map((m) => ({ email: m.email, ...attendanceFor(records, room.id, m.email) })).sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0));
  const below = rows.filter((r) => r.pct !== null && r.pct < MIN_ATTENDANCE).length;
  const avg = rows.length ? rows.reduce((s, r) => s + (r.pct ?? 0), 0) / rows.length : 0;

  const download = () => {
    const header = ["Roll", ...held.map((r) => `${r.date} ${r.start}`), "Attended", "Held", "%"];
    const lines = rows.map((r) => [rollFromEmail(r.email).toUpperCase(), ...held.map((h) => (h.present[r.email] ? "P" : "A")), r.attended, r.held, r.pct?.toFixed(1) ?? ""]);
    const url = URL.createObjectURL(new Blob([[header, ...lines].map((l) => l.join(",")).join("\n")], { type: "text/csv" }));
    Object.assign(document.createElement("a"), { href: url, download: `attendance-${room.courseCode ?? room.id}.csv` }).click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select value={room.id} onChange={(e) => setRoomId(e.target.value)} className={clsx(inputCls, "w-auto min-w-[260px]")}>
          {rooms.map((r) => <option key={r.id} value={r.id}>{r.name} · {r.section}</option>)}
        </select>
        <Button variant="secondary" onClick={download} disabled={!held.length}><Download className="size-4" /> Download CSV</Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Classes held" value={held.length} hint="with attendance taken" />
        <Stat label="Class average" value={`${avg.toFixed(0)}%`} />
        <Stat label={`Below ${MIN_ATTENDANCE}%`} value={below} hint={below ? "see the orange rows" : "everyone is above the minimum"} />
      </div>
      <section className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-[13px]">
            <thead className="text-[11px] text-muted">
              <tr className="border-b border-line">
                <th className="px-5 py-2 text-left font-medium">Student</th>
                {cols.map((c) => <th key={c.id} className="px-1 py-2 text-center font-medium" title={c.label}>{shortDate(c.date)}</th>)}
                <th className="px-3 py-2 text-right font-medium">Attended</th>
                <th className="px-5 py-2 text-right font-medium">%</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const low = r.pct !== null && r.pct < MIN_ATTENDANCE;
                const need = classesToRecover(r.held, r.attended);
                return (
                  <tr key={r.email} className={clsx("border-b border-line last:border-0", low && "bg-orange/[0.05]")}>
                    <td className="px-5 py-2 font-mono text-[12.5px] uppercase text-ink">{rollFromEmail(r.email)}</td>
                    {cols.map((c) => (
                      <td key={c.id} className="px-1 py-2 text-center">
                        <span className={clsx("inline-block size-2.5 rounded-full", c.present[r.email] ? "bg-brand" : "bg-line-strong")} title={c.present[r.email] ? "Present" : "Absent"} />
                      </td>
                    ))}
                    <td className="px-3 py-2 text-right font-mono text-ink-2">{r.attended}/{r.held}</td>
                    <td className="px-5 py-2 text-right">
                      <span className={clsx("font-mono font-semibold", low ? "text-orange" : "text-ink")}>{r.pct?.toFixed(0) ?? "–"}%</span>
                      {low && <span className="block text-[11px] text-muted">needs {need} more in a row</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

// ---------------- student ----------------

function Ring({ pct }: { pct: number | null }) {
  const v = pct ?? 0;
  const C = 2 * Math.PI * 26;
  const low = pct !== null && pct < MIN_ATTENDANCE;
  return (
    <svg viewBox="0 0 64 64" className="size-16 -rotate-90" aria-hidden>
      <circle cx="32" cy="32" r="26" className="fill-none stroke-[var(--color-sunken)]" strokeWidth="7" />
      <circle cx="32" cy="32" r="26" className={clsx("fill-none", low ? "stroke-[var(--color-orange)]" : "stroke-[var(--color-brand)]")} strokeWidth="7" strokeLinecap="round" strokeDasharray={`${(v / 100) * C} ${C}`} />
    </svg>
  );
}

export function CheckInResultCard({ result }: { result: CheckInResult }) {
  const { classrooms } = useClassrooms();
  if (!result.ok)
    return (
      <div className="flex items-start gap-3 rounded-xl bg-orange/10 px-4 py-3 text-[13.5px] text-ink">
        <XCircle className="mt-0.5 size-5 shrink-0 text-orange" /> {result.reason}
      </div>
    );
  const room = classrooms.find((c) => c.id === result.record.classroomId);
  return (
    <div className="flex items-start gap-3 rounded-xl bg-emerald-500/10 px-4 py-3 text-[13.5px] text-ink">
      <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
      <span>{result.already ? "You were already marked present" : "You are marked present"} for <b>{room?.name ?? "this class"}</b>, {result.record.label.toLowerCase()}.</span>
    </div>
  );
}

function StudentAttendance() {
  const { email } = useViewer();
  const { classrooms } = useClassrooms();
  const { records, checkIn, ready } = useAttendance();
  const rooms = classrooms.filter((c) => c.members.some((m) => m.email === email));
  const [code, setCode] = useState("");
  const [result, setResult] = useState<CheckInResult | null>(null);
  const stats = useMemo(() => rooms.map((r) => ({ room: r, ...attendanceFor(records, r.id, email), recent: records.filter((x) => x.classroomId === r.id).sort((a, b) => a.date.localeCompare(b.date)).slice(-10) })), [rooms, records, email]);

  if (!ready) return <Page title="Attendance"><div className="h-40" /></Page>;
  return (
    <Page wide title="Attendance" subtitle={`Mark yourself present with the code on the classroom screen. You need ${MIN_ATTENDANCE}% in every course to sit the end-sem exam.`}>
      <NudgeBanner />
      <section className="card p-5">
        <h2 className="text-[15px] font-semibold text-ink">I&apos;m in class</h2>
        <p className="mt-1 text-[12.5px] text-muted">Scan the QR code with your phone camera, or type the 6-letter code shown under it.</p>
        <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); setResult(checkIn(email, { token: code })); setCode(""); }}>
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))} placeholder="ABC123" aria-label="Attendance code"
            className={clsx(inputCls, "!w-[200px] text-center font-mono text-[20px] uppercase tracking-[0.3em]")} />
          <Button type="submit" disabled={code.length !== 6}>Mark me present</Button>
        </form>
        {result && <div className="mt-3"><CheckInResultCard result={result} /></div>}
      </section>

      {!rooms.length && <div className="mt-4"><Empty title="You are not in a classroom yet">Your instructor adds you with your LNMIIT email.</Empty></div>}
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {stats.map(({ room, held, attended, pct, recent }) => {
          const need = classesToRecover(held, attended);
          const low = pct !== null && pct < MIN_ATTENDANCE;
          const canMiss = pct !== null && !low ? Math.floor((attended * 100) / MIN_ATTENDANCE - held) : 0;
          return (
            <section key={room.id} className="card p-5">
              <div className="flex items-center gap-4">
                <div className="relative grid place-items-center">
                  <Ring pct={pct} />
                  <span className={clsx("absolute font-mono text-[13px] font-semibold", low ? "text-orange" : "text-ink")}>{pct === null ? "–" : `${pct.toFixed(0)}%`}</span>
                </div>
                <div className="min-w-0">
                  <h3 className="truncate text-[15px] font-semibold text-ink">{room.name}</h3>
                  <p className="text-[12.5px] text-muted">{attended} of {held} classes attended</p>
                </div>
              </div>
              <p className={clsx("mt-3 text-[13px]", low ? "text-orange" : "text-ink-2")}>
                {pct === null ? "No classes with attendance yet." : low ? `Below ${MIN_ATTENDANCE}%. Attend the next ${need} classes in a row to get back to ${MIN_ATTENDANCE}%.` : canMiss > 0 ? `You are safe. You can miss ${canMiss} more class${canMiss === 1 ? "" : "es"} and stay above ${MIN_ATTENDANCE}%.` : `Right at the line. Don't miss the next class.`}
              </p>
              <div className="mt-3 flex gap-1">
                {recent.map((r) => <span key={r.id} title={`${shortDate(r.date)}: ${r.present[email] ? "present" : "absent"}`} className={clsx("h-2 flex-1 rounded-full", r.present[email] ? "bg-brand" : "bg-orange/60")} />)}
              </div>
              <p className="mt-1 text-[11px] text-muted">last {recent.length} classes</p>
            </section>
          );
        })}
      </div>
    </Page>
  );
}
