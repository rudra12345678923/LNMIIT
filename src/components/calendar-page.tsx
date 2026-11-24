"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import clsx from "clsx";
import { CalendarPlus, Check, ChevronLeft, ChevronRight, Sparkles, Trash2, X } from "lucide-react";
import { useApp } from "@/components/providers";
import { useViewer } from "@/lib/viewer";
import { useClassrooms } from "@/lib/classrooms";
import { getCif } from "@/lib/knowledge";
import {
  addDays, fmtTime, parseYmd, planSyllabus, sessionEnd, startOfWeek, syllabusTopics, toMin, today, useAcademics, ymd,
  type ClassSession, type SessionKind,
} from "@/lib/academics";
import { uid, useUserState } from "@/lib/user-data";
import { COLORS } from "@/lib/workspaces";
import { Button, Chip, Field, Page, Tabs, inputCls } from "@/components/ui";

interface PersonalEvent { id: string; date: string; start: string; minutes: number; title: string; kind: "Personal" | "Deadline" | "Exam" }

const HOURS = Array.from({ length: 11 }, (_, i) => 8 + i); // 8 AM to 6 PM
const ROW = 52; // px per hour
const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const colorFor = (id: string) => COLORS[[...id].reduce((s, c) => s + c.charCodeAt(0), 0) % COLORS.length];

type Selected = { type: "session"; id: string } | { type: "event"; id: string } | { type: "new"; tab: "class" | "plan" | "event"; date?: string } | null;

// The grid shows Mon to Sat, so on a Sunday open the coming week.
const thisWeek = () => startOfWeek(addDays(new Date(), new Date().getDay() === 0 ? 1 : 0));

export function CalendarPage() {
  const { role } = useApp();
  const { email } = useViewer();
  const { classrooms } = useClassrooms();
  const { sessions, ready } = useAcademics();
  const [events, setEvents] = useUserState<PersonalEvent[]>("calendar-events", () => []);
  const [week, setWeek] = useState(() => thisWeek());
  const [sel, setSel] = useState<Selected>(null);

  const rooms = useMemo(
    () => (role === "faculty" ? classrooms.filter((c) => c.owner === email) : classrooms.filter((c) => c.members.some((m) => m.email === email))),
    [classrooms, role, email],
  );
  const roomIds = new Set(rooms.map((r) => r.id));
  const mine = sessions.filter((s) => roomIds.has(s.classroomId));
  const days = DAY_NAMES.map((_, i) => ymd(addDays(week, i)));
  const inWeek = mine.filter((s) => days.includes(s.date));
  const evInWeek = events.filter((e) => days.includes(e.date));
  const upcoming = mine.filter((s) => s.date >= today()).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)).slice(0, 5);

  const label = `${week.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} – ${addDays(week, 5).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`;

  return (
    <Page
      wide
      title="Calendar"
      subtitle={role === "faculty"
        ? "Schedule classes with the syllabus topics you'll teach. Students in the classroom see them straight away."
        : "Your classes from every classroom you're in, plus your own reminders. Tick off what you've studied after each class."}
      action={
        <div className="flex flex-wrap gap-2">
          {role === "faculty" && <Button variant="secondary" onClick={() => setSel({ type: "new", tab: "plan" })}><Sparkles className="size-4" /> Plan syllabus</Button>}
          <Button onClick={() => setSel({ type: "new", tab: role === "faculty" ? "class" : "event" })}><CalendarPlus className="size-4" /> {role === "faculty" ? "Schedule class" : "Add reminder"}</Button>
        </div>
      }
    >
      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <div className="flex items-center gap-1">
              <button onClick={() => setWeek(addDays(week, -7))} className="grid size-8 place-items-center rounded-lg hover:bg-sunken" aria-label="Previous week"><ChevronLeft className="size-4" /></button>
              <button onClick={() => setWeek(addDays(week, 7))} className="grid size-8 place-items-center rounded-lg hover:bg-sunken" aria-label="Next week"><ChevronRight className="size-4" /></button>
              <p className="ml-2 text-[14.5px] font-semibold text-ink">{label}</p>
            </div>
            <Button size="sm" variant="ghost" onClick={() => setWeek(thisWeek())}>Today</Button>
          </div>

          <div className="overflow-x-auto">
            <div className="grid min-w-[760px]" style={{ gridTemplateColumns: "56px repeat(6, 1fr)" }}>
              <div />
              {days.map((d, i) => (
                <div key={d} className={clsx("border-b border-l border-line px-2 py-2 text-center", d === today() && "bg-brand-soft")}>
                  <p className="text-[11.5px] text-muted">{DAY_NAMES[i]}</p>
                  <p className={clsx("text-[16px] font-semibold", d === today() ? "text-brand-ink" : "text-ink")}>{parseYmd(d).getDate()}</p>
                </div>
              ))}
              <div className="relative">
                {HOURS.map((h) => <div key={h} style={{ height: ROW }} className="pr-2 pt-0.5 text-right font-mono text-[10.5px] text-muted">{((h + 11) % 12) + 1} {h < 12 ? "AM" : "PM"}</div>)}
              </div>
              {days.map((d) => (
                <div key={d} className="relative border-l border-line" style={{ height: ROW * HOURS.length }} onDoubleClick={() => setSel({ type: "new", tab: role === "faculty" ? "class" : "event", date: d })}>
                  {HOURS.map((h) => <div key={h} style={{ height: ROW }} className="border-b border-line/70" />)}
                  {inWeek.filter((s) => s.date === d).map((s) => {
                    const room = rooms.find((r) => r.id === s.classroomId);
                    const c = colorFor(s.classroomId);
                    return (
                      <button
                        key={s.id}
                        onClick={() => setSel({ type: "session", id: s.id })}
                        className={clsx("absolute inset-x-1 overflow-hidden rounded-lg border-l-[3px] px-2 py-1 text-left transition-shadow hover:shadow-md", sel?.type === "session" && sel.id === s.id && "ring-2 ring-brand")}
                        style={{ top: ((toMin(s.start) - 480) / 60) * ROW + 1, height: Math.max(26, (s.minutes / 60) * ROW - 2), borderColor: c, background: `${c}1a` }}
                      >
                        <p className="truncate text-[12px] font-semibold text-ink">{s.courseCode} · {s.kind}</p>
                        <p className="truncate text-[11.5px] text-ink-2">{s.topics.join(", ") || room?.name}</p>
                        {s.taught && <Check className="absolute right-1 top-1 size-3.5 text-emerald-600" />}
                      </button>
                    );
                  })}
                  {evInWeek.filter((e) => e.date === d).map((e) => (
                    <button
                      key={e.id}
                      onClick={() => setSel({ type: "event", id: e.id })}
                      className="absolute inset-x-1 overflow-hidden rounded-lg border border-dashed border-orange/60 bg-orange/5 px-2 py-1 text-left"
                      style={{ top: ((toMin(e.start) - 480) / 60) * ROW + 1, height: Math.max(24, (e.minutes / 60) * ROW - 2) }}
                    >
                      <p className="truncate text-[12px] font-semibold text-orange">{e.kind}</p>
                      <p className="truncate text-[11.5px] text-ink-2">{e.title}</p>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>

        <aside className="flex flex-col gap-5">
          {sel?.type === "session" && ready && <SessionPanel s={sessions.find((x) => x.id === sel.id)} onClose={() => setSel(null)} />}
          {sel?.type === "event" && <EventPanel e={events.find((x) => x.id === sel.id)} onClose={() => setSel(null)} onRemove={(id) => { setEvents((l) => l.filter((x) => x.id !== id)); setSel(null); }} />}
          {sel?.type === "new" && (
            <NewPanel
              initial={sel.tab}
              date={sel.date}
              rooms={rooms.map((r) => ({ id: r.id, name: r.name, code: r.courseCode }))}
              onEvent={(e) => { setEvents((l) => [...l, { ...e, id: uid() }]); setSel(null); }}
              onClose={() => setSel(null)}
              onJump={(d) => setWeek(startOfWeek(parseYmd(d)))}
            />
          )}
          {!sel && (
            <div className="card p-5">
              <p className="text-[14px] font-semibold text-ink">Coming up</p>
              {upcoming.length ? (
                <ul className="mt-3 space-y-3">
                  {upcoming.map((s) => (
                    <li key={s.id}>
                      <button onClick={() => { setWeek(startOfWeek(parseYmd(s.date))); setSel({ type: "session", id: s.id }); }} className="flex w-full gap-3 text-left">
                        <span className="mt-1 size-2.5 shrink-0 rounded-full" style={{ background: colorFor(s.classroomId) }} />
                        <span className="min-w-0">
                          <span className="block text-[13.5px] font-medium text-ink">{s.courseCode} {s.kind.toLowerCase()} · {parseYmd(s.date).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}, {fmtTime(s.start)}</span>
                          <span className="block truncate text-[12.5px] text-muted">{s.topics.join(", ")}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-2 text-[13.5px] text-ink-2">{rooms.length ? "No classes scheduled yet." : role === "faculty" ? "Create a classroom first, then schedule its classes." : "You'll see classes here once you're added to a classroom."}</p>}
              <p className="mt-4 text-[12px] text-muted">Tip: double-click a day to add something on that day.</p>
            </div>
          )}
          {role === "faculty" && !sel && <CoverageCard rooms={rooms.map((r) => ({ id: r.id, name: r.name, code: r.courseCode }))} sessions={mine} />}
        </aside>
      </div>
    </Page>
  );
}

function CoverageCard({ rooms, sessions }: { rooms: { id: string; name: string; code?: string }[]; sessions: ClassSession[] }) {
  return (
    <div className="card p-5">
      <p className="text-[14px] font-semibold text-ink">Syllabus covered</p>
      <ul className="mt-3 space-y-3">
        {rooms.map((r) => {
          const all = syllabusTopics(r.code).length;
          const taught = new Set(sessions.filter((s) => s.classroomId === r.id && s.taught).flatMap((s) => s.topics)).size;
          const planned = new Set(sessions.filter((s) => s.classroomId === r.id).flatMap((s) => s.topics)).size;
          const pct = all ? Math.round((taught / all) * 100) : 0;
          return (
            <li key={r.id}>
              <div className="flex justify-between text-[13px]"><span className="text-ink">{r.name}</span><span className="font-mono text-muted">{pct}%</span></div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-sunken">
                <div className="h-full rounded-full bg-brand/30" style={{ width: `${all ? (planned / all) * 100 : 0}%` }}>
                  <div className="h-full rounded-full bg-brand" style={{ width: `${planned ? (taught / planned) * 100 : 0}%` }} />
                </div>
              </div>
              <p className="mt-1 text-[11.5px] text-muted">{taught} taught · {planned - taught} planned · {all - planned} not yet scheduled</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function SessionPanel({ s, onClose }: { s?: ClassSession; onClose: () => void }) {
  const { role } = useApp();
  const { email } = useViewer();
  const { logs, logStudy, updateSession, removeSession } = useAcademics();
  const { classrooms } = useClassrooms();
  if (!s) return null;
  const room = classrooms.find((r) => r.id === s.classroomId);
  const cif = s.courseCode ? getCif(s.courseCode) : undefined;
  const mineStudied = logs.filter((l) => l.email === email && l.classroomId === s.classroomId && s.topics.includes(l.topic));
  const studiedBy = new Set(logs.filter((l) => l.classroomId === s.classroomId && s.topics.includes(l.topic)).map((l) => l.email));

  return (
    <div className="card p-5 animate-rise">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Chip tone="brand">{s.kind}</Chip>
          <p className="mt-2 text-[17px] font-semibold text-ink">{cif?.title ?? room?.name}</p>
          <p className="text-[13px] text-muted">
            {parseYmd(s.date).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short" })} · {fmtTime(s.start)}–{fmtTime(sessionEnd(s))}{s.room ? ` · ${s.room}` : ""}
          </p>
        </div>
        <button onClick={onClose} aria-label="Close"><X className="size-4 text-muted" /></button>
      </div>
      {s.unit && <p className="mt-4 text-[12.5px] text-muted">Unit: {s.unit}</p>}
      <ul className="mt-2 space-y-1.5">
        {s.topics.map((t) => {
          const done = mineStudied.some((l) => l.topic === t);
          return (
            <li key={t} className="flex items-center justify-between gap-2 text-[14px] text-ink">
              <span>{t}</span>
              {role === "student" && (done
                ? <Chip tone="green"><Check className="size-3" /> Studied</Chip>
                : <Button size="sm" variant="secondary" onClick={() => logStudy({ email, classroomId: s.classroomId, date: today(), minutes: 30, topic: t, source: "class" })}>I studied this</Button>)}
            </li>
          );
        })}
      </ul>
      {s.note && <p className="mt-3 rounded-lg bg-sunken p-3 text-[13px] text-ink-2">{s.note}</p>}

      {role === "faculty" ? (
        <div className="mt-5 border-t border-line pt-4">
          <p className="text-[13px] text-ink-2">{studiedBy.size} of {room?.members.length ?? 0} students have studied these topics.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant={s.taught ? "secondary" : "primary"} onClick={() => updateSession(s.id, { taught: !s.taught })}>
              <Check className="size-4" /> {s.taught ? "Marked as taught" : "Mark as taught"}
            </Button>
            <Button size="sm" variant="danger" onClick={() => { removeSession(s.id); onClose(); }}><Trash2 className="size-4" /> Cancel class</Button>
          </div>
        </div>
      ) : (
        s.courseCode && <Link href={`/courses/${s.courseCode.toLowerCase()}`} className="mt-5 inline-block text-[13px] text-brand-ink hover:underline">Open the course form</Link>
      )}
    </div>
  );
}

function EventPanel({ e, onClose, onRemove }: { e?: PersonalEvent; onClose: () => void; onRemove: (id: string) => void }) {
  if (!e) return null;
  return (
    <div className="card p-5 animate-rise">
      <div className="flex items-start justify-between">
        <div>
          <Chip tone="orange">{e.kind}</Chip>
          <p className="mt-2 text-[17px] font-semibold text-ink">{e.title}</p>
          <p className="text-[13px] text-muted">{parseYmd(e.date).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short" })} · {fmtTime(e.start)}</p>
        </div>
        <button onClick={onClose} aria-label="Close"><X className="size-4 text-muted" /></button>
      </div>
      <Button className="mt-4" size="sm" variant="danger" onClick={() => onRemove(e.id)}><Trash2 className="size-4" /> Delete</Button>
    </div>
  );
}

function NewPanel({ initial, date, rooms, onEvent, onClose, onJump }: {
  initial: "class" | "plan" | "event"; date?: string; rooms: { id: string; name: string; code?: string }[];
  onEvent: (e: Omit<PersonalEvent, "id">) => void; onClose: () => void; onJump: (date: string) => void;
}) {
  const { role } = useApp();
  const { email } = useViewer();
  const { sessions, addSessions } = useAcademics();
  const [tab, setTab] = useState(initial);
  const [roomId, setRoomId] = useState(rooms[0]?.id ?? "");
  const room = rooms.find((r) => r.id === roomId);
  const topics = useMemo(() => syllabusTopics(room?.code), [room?.code]);
  const units = [...new Set(topics.map((t) => t.unit))];
  const [unit, setUnit] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [f, setF] = useState({ date: date ?? today(), start: "10:00", minutes: 50, kind: "Lecture" as SessionKind, room: "", note: "", title: "", evKind: "Personal" as PersonalEvent["kind"] });
  const [plan, setPlan] = useState({ from: today(), weekdays: [1, 3, 5], start: "10:00", minutes: 50, perClass: 2, room: "" });
  const [done, setDone] = useState<string | null>(null);
  const scheduled = new Set(sessions.filter((s) => s.classroomId === roomId).flatMap((s) => s.topics));
  const preview = tab === "plan" && room?.code ? planSyllabus({ ...plan, classroomId: roomId, courseCode: room.code, existing: sessions, by: email }) : [];

  const tabs = role === "faculty"
    ? [{ id: "class" as const, label: "Class" }, { id: "plan" as const, label: "Plan syllabus" }, { id: "event" as const, label: "Reminder" }]
    : [{ id: "event" as const, label: "Reminder" }];

  return (
    <div className="card p-5 animate-rise">
      <div className="flex items-center justify-between">
        <Tabs value={tab} onChange={(t) => { setTab(t); setDone(null); }} items={tabs} />
        <button onClick={onClose} aria-label="Close"><X className="size-4 text-muted" /></button>
      </div>

      {tab !== "event" && !rooms.length && <p className="mt-4 text-[13.5px] text-ink-2">Create a classroom first. <Link href="/classrooms" className="text-brand-ink underline">Classrooms</Link></p>}

      {tab === "class" && rooms.length > 0 && (
        <form className="mt-4 grid gap-3" onSubmit={(e) => {
          e.preventDefault();
          addSessions([{ classroomId: roomId, courseCode: room?.code, date: f.date, start: f.start, minutes: f.minutes, kind: f.kind, unit: unit || undefined, topics: picked, room: f.room || undefined, note: f.note || undefined, taught: false, createdBy: email }]);
          onJump(f.date); onClose();
        }}>
          <Field label="Classroom">
            <select value={roomId} onChange={(e) => { setRoomId(e.target.value); setUnit(""); setPicked([]); }} className={inputCls}>
              {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}{r.code ? ` (${r.code})` : ""}</option>)}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date"><input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} className={inputCls} required /></Field>
            <Field label="Starts"><input type="time" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} className={inputCls} required /></Field>
            <Field label="Type">
              <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as SessionKind, minutes: e.target.value === "Lab" ? 120 : 50 })} className={inputCls}>
                {(["Lecture", "Lab", "Tutorial", "Quiz"] as SessionKind[]).map((k) => <option key={k}>{k}</option>)}
              </select>
            </Field>
            <Field label="Minutes"><input type="number" min={15} step={5} value={f.minutes} onChange={(e) => setF({ ...f, minutes: Number(e.target.value) })} className={inputCls} /></Field>
          </div>
          {units.length > 0 && (
            <Field label="Unit">
              <select value={unit} onChange={(e) => { setUnit(e.target.value); setPicked(topics.filter((t) => t.unit === e.target.value && !scheduled.has(t.topic)).slice(0, 2).map((t) => t.topic)); }} className={inputCls}>
                <option value="">Pick a unit from the syllabus</option>
                {units.map((u) => <option key={u}>{u}</option>)}
              </select>
            </Field>
          )}
          {unit && (
            <div>
              <p className="text-[13px] font-medium text-ink-2">Topics to teach</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {topics.filter((t) => t.unit === unit).map((t) => {
                  const on = picked.includes(t.topic);
                  return (
                    <button type="button" key={t.topic} onClick={() => setPicked(on ? picked.filter((x) => x !== t.topic) : [...picked, t.topic])}
                      className={clsx("rounded-full border px-2.5 py-1 text-[12.5px]", on ? "border-brand bg-brand-soft text-brand-ink" : "border-line-strong text-ink-2", scheduled.has(t.topic) && !on && "opacity-50")}>
                      {t.topic}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1 text-[11.5px] text-muted">Faded topics are already scheduled.</p>
            </div>
          )}
          <Field label="Room (optional)"><input value={f.room} onChange={(e) => setF({ ...f, room: e.target.value })} placeholder="e.g. LT-3" className={inputCls} /></Field>
          <Field label="Note for students (optional)"><input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="e.g. Bring laptops" className={inputCls} /></Field>
          <Button type="submit">Schedule</Button>
        </form>
      )}

      {tab === "plan" && rooms.length > 0 && (
        <div className="mt-4 grid gap-3">
          <p className="text-[13px] text-ink-2">Spreads the syllabus topics that aren&apos;t scheduled yet over your weekly class slots, in unit order.</p>
          <Field label="Classroom">
            <select value={roomId} onChange={(e) => setRoomId(e.target.value)} className={inputCls}>
              {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}{r.code ? ` (${r.code})` : ""}</option>)}
            </select>
          </Field>
          <div>
            <p className="text-[13px] font-medium text-ink-2">Class days</p>
            <div className="mt-2 flex gap-1.5">
              {DAY_NAMES.map((d, i) => {
                const wd = i + 1; const on = plan.weekdays.includes(wd);
                return <button key={d} type="button" onClick={() => setPlan({ ...plan, weekdays: on ? plan.weekdays.filter((x) => x !== wd) : [...plan.weekdays, wd] })} className={clsx("h-8 w-10 rounded-lg text-[12.5px] font-medium", on ? "bg-brand text-white" : "bg-sunken text-ink-2")}>{d}</button>;
              })}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Starting"><input type="date" value={plan.from} onChange={(e) => setPlan({ ...plan, from: e.target.value })} className={inputCls} /></Field>
            <Field label="Time"><input type="time" value={plan.start} onChange={(e) => setPlan({ ...plan, start: e.target.value })} className={inputCls} /></Field>
            <Field label="Minutes"><input type="number" min={15} step={5} value={plan.minutes} onChange={(e) => setPlan({ ...plan, minutes: Number(e.target.value) })} className={inputCls} /></Field>
            <Field label="Topics per class"><input type="number" min={1} max={6} value={plan.perClass} onChange={(e) => setPlan({ ...plan, perClass: Number(e.target.value) })} className={inputCls} /></Field>
          </div>
          {!room?.code ? <p className="text-[13px] text-orange">Link this classroom to a course to plan from its syllabus.</p>
            : done ? <p className="text-[13.5px] text-emerald-600">{done}</p>
            : preview.length ? (
              <>
                <p className="text-[13px] text-ink-2">{preview.length} classes, {parseYmd(preview[0].date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} to {parseYmd(preview[preview.length - 1].date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}.</p>
                <ul className="max-h-[180px] space-y-1 overflow-y-auto rounded-lg bg-sunken p-3 text-[12.5px] text-ink-2">
                  {preview.slice(0, 40).map((p, i) => <li key={i}><span className="font-mono text-muted">{p.date.slice(5)}</span> {p.topics.join(", ")}</li>)}
                </ul>
                <Button onClick={() => { addSessions(preview); setDone(`Scheduled ${preview.length} classes. Students in the classroom can see them now.`); onJump(preview[0].date); }}>
                  <Sparkles className="size-4" /> Schedule {preview.length} classes
                </Button>
              </>
            ) : <p className="text-[13px] text-ink-2">Every syllabus topic is already scheduled.</p>}
        </div>
      )}

      {tab === "event" && (
        <form className="mt-4 grid gap-3" onSubmit={(e) => { e.preventDefault(); if (!f.title.trim()) return; onEvent({ date: f.date, start: f.start, minutes: 60, title: f.title.trim(), kind: f.evKind }); onJump(f.date); }}>
          <Field label="What"><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder={role === "faculty" ? "e.g. Department meeting" : "e.g. Revise unit 2"} className={inputCls} required /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date"><input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} className={inputCls} /></Field>
            <Field label="Time"><input type="time" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} className={inputCls} /></Field>
          </div>
          <Field label="Type">
            <select value={f.evKind} onChange={(e) => setF({ ...f, evKind: e.target.value as PersonalEvent["kind"] })} className={inputCls}>
              {(["Personal", "Deadline", "Exam"] as const).map((k) => <option key={k}>{k}</option>)}
            </select>
          </Field>
          <p className="text-[12px] text-muted">Only you can see your reminders.</p>
          <Button type="submit">Add</Button>
        </form>
      )}
    </div>
  );
}
