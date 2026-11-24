"use client";

import clsx from "clsx";
import { useMemo, useState } from "react";
import { useApp } from "@/components/providers";
import { useViewer } from "@/lib/viewer";
import { addDays, parseYmd, syllabusTopics, today, useAcademics, ymd, type StudyLog } from "@/lib/academics";
import { rollFromEmail, useClassrooms } from "@/lib/classrooms";
import { Button, Chip, Empty, Field, Page, Stat, inputCls } from "@/components/ui";
import { EarlyWarningPanel, NudgeBanner } from "@/components/early-warning";

// Student progress. Faculty see each classroom: how much of the syllabus has
// been taught, who is keeping up with study and who has gone quiet. Students
// see their own study time and the taught topics they have not revised yet.

const DAYS = 14;

function lastDays(n: number) {
  const now = new Date();
  return Array.from({ length: n }, (_, i) => ymd(addDays(now, i - n + 1)));
}

type Status = "On track" | "Slipping" | "Inactive";
function statusOf(logs: StudyLog[], taughtTopics: number): { status: Status; week: number; last?: string; covered: number } {
  const weekAgo = ymd(addDays(new Date(), -6));
  const week = logs.filter((l) => l.date >= weekAgo).reduce((a, l) => a + l.minutes, 0);
  const last = logs.map((l) => l.date).sort().at(-1);
  const covered = new Set(logs.map((l) => l.topic)).size;
  const ratio = taughtTopics ? covered / taughtTopics : 1;
  const status: Status = !last || last < weekAgo ? "Inactive" : week < 120 || ratio < 0.35 ? "Slipping" : "On track";
  return { status, week, last, covered };
}

const tone = (s: Status) => (s === "On track" ? "green" : s === "Slipping" ? "orange" : "neutral") as "green" | "orange" | "neutral";

function ago(date?: string) {
  if (!date) return "Never";
  const d = Math.round((parseYmd(today()).getTime() - parseYmd(date).getTime()) / 86_400_000);
  return d === 0 ? "Today" : d === 1 ? "Yesterday" : `${d} days ago`;
}

/** Daily minutes as columns. Plain SVG, sized by its container. */
function Bars({ days, values, highlight }: { days: string[]; values: number[]; highlight?: number }) {
  const max = Math.max(60, ...values);
  const step = max > 300 ? 120 : max > 120 ? 60 : 30;
  const top = Math.ceil(max / step) * step;
  const W = 640, H = 180, L = 36, B = 22, bw = (W - L) / days.length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Study minutes per day">
      {Array.from({ length: top / step + 1 }, (_, i) => {
        const y = H - B - ((i * step) / top) * (H - B - 8);
        return (
          <g key={i}>
            <line x1={L} x2={W} y1={y} y2={y} className="stroke-[var(--color-line)]" strokeWidth={1} />
            <text x={L - 6} y={y + 4} textAnchor="end" className="fill-[var(--color-muted)] text-[10px]">{i * step}</text>
          </g>
        );
      })}
      {values.map((v, i) => {
        const h = (v / top) * (H - B - 8);
        const d = parseYmd(days[i]);
        return (
          <g key={days[i]}>
            <title>{`${d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}: ${v} min`}</title>
            <rect x={L + i * bw + bw * 0.18} y={H - B - h} width={bw * 0.64} height={Math.max(h, v ? 2 : 0)} rx={3}
              className={i === (highlight ?? days.length - 1) ? "fill-[var(--color-orange)]" : "fill-[var(--color-brand)]"} />
            {(i % 2 === days.length % 2 || days.length <= 7) && (
              <text x={L + i * bw + bw / 2} y={H - 6} textAnchor="middle" className="fill-[var(--color-muted)] text-[10px]">
                {d.toLocaleDateString(undefined, { day: "numeric", month: "short" })}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function Spark({ values }: { values: number[] }) {
  const max = Math.max(30, ...values);
  return (
    <svg viewBox={`0 0 ${values.length * 6} 24`} className="h-6 w-[84px]" aria-hidden>
      {values.map((v, i) => (
        <rect key={i} x={i * 6 + 1} y={24 - (v / max) * 22} width={4} height={Math.max((v / max) * 22, v ? 1.5 : 0.75)} rx={1}
          className={v ? "fill-[var(--color-brand)]" : "fill-[var(--color-line-strong)]"} />
      ))}
    </svg>
  );
}

export function ProgressPage() {
  const { role } = useApp();
  return role === "faculty" ? <FacultyProgress /> : <StudentProgress />;
}

function FacultyProgress() {
  const { email } = useViewer();
  const { classrooms } = useClassrooms();
  const { sessions, logs, ready } = useAcademics();
  const rooms = classrooms.filter((c) => c.owner === email);
  const [roomId, setRoomId] = useState("");
  const room = rooms.find((r) => r.id === roomId) ?? rooms[0];
  const [filter, setFilter] = useState<Status | "All">("All");
  const days = lastDays(DAYS);

  const data = useMemo(() => {
    if (!room) return null;
    const roomSessions = sessions.filter((s) => s.classroomId === room.id);
    const taught = roomSessions.filter((s) => s.taught);
    const taughtTopics = new Set(taught.flatMap((s) => s.topics));
    const syllabus = syllabusTopics(room.courseCode);
    const roomLogs = logs.filter((l) => l.classroomId === room.id);
    const students = room.members.map((m) => {
      const mine = roomLogs.filter((l) => l.email === m.email);
      const st = statusOf(mine, taughtTopics.size);
      const daily = days.map((d) => mine.filter((l) => l.date === d).reduce((a, l) => a + l.minutes, 0));
      const missed = [...taughtTopics].filter((t) => !mine.some((l) => l.topic === t));
      return { email: m.email, ...st, daily, missed };
    });
    const daily = days.map((d) => roomLogs.filter((l) => l.date === d).reduce((a, l) => a + l.minutes, 0));
    // Topics taught but revised by fewer than half the class: worth a recap.
    const weak = [...taughtTopics]
      .map((t) => ({ t, n: new Set(roomLogs.filter((l) => l.topic === t).map((l) => l.email)).size }))
      .filter((x) => x.n < room.members.length / 2)
      .sort((a, b) => a.n - b.n)
      .slice(0, 6);
    return { taught, taughtTopics, syllabus, students, daily, weak };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room, sessions, logs]);

  if (!ready) return <Page title="Student progress"><div className="h-40" /></Page>;
  if (!room || !data)
    return (
      <Page title="Student progress" eyebrow="Teaching">
        <Empty title="No classrooms yet">Create a classroom and add students. Their study activity will show up here.</Empty>
      </Page>
    );

  const active = data.students.filter((s) => s.status !== "Inactive").length;
  const coverage = data.syllabus.length ? Math.round((data.syllabus.filter((t) => data.taughtTopics.has(t.topic)).length / data.syllabus.length) * 100) : 0;
  const counts = { "On track": 0, Slipping: 0, Inactive: 0 } as Record<Status, number>;
  data.students.forEach((s) => counts[s.status]++);
  const shown = data.students.filter((s) => filter === "All" || s.status === filter).sort((a, b) => a.week - b.week);

  return (
    <Page
      wide
      eyebrow="Teaching"
      title="Student progress"
      subtitle="Who is keeping up after class. Study time comes from what students log on their calendar and progress page."
      action={
        <select value={room.id} onChange={(e) => setRoomId(e.target.value)} className={clsx(inputCls, "w-auto min-w-[240px]")}>
          {rooms.map((r) => <option key={r.id} value={r.id}>{r.name} · {r.section}</option>)}
        </select>
      }
    >
      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="Syllabus taught" value={`${coverage}%`} hint={`${data.taught.length} classes held`} />
        <Stat label="Studied this week" value={`${active}/${room.members.length}`} hint="students active in the last 7 days" />
        <Stat label="Class study time" value={`${Math.round(data.daily.slice(-7).reduce((a, b) => a + b, 0) / 60)} h`} hint="last 7 days, all students" />
        <Stat label="Need attention" value={counts.Slipping + counts.Inactive} hint={`${counts.Slipping} slipping, ${counts.Inactive} inactive`} />
      </div>

      <EarlyWarningPanel room={room} />

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <section className="card p-5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[15px] font-semibold text-ink">Study minutes per day</h2>
            <span className="text-[12px] text-muted">last {DAYS} days · today in orange</span>
          </div>
          <div className="mt-3"><Bars days={days} values={data.daily} /></div>
        </section>
        <section className="card p-5">
          <h2 className="text-[15px] font-semibold text-ink">Topics to recap</h2>
          <p className="mt-1 text-[12.5px] text-muted">Taught, but revised by fewer than half the class.</p>
          {data.weak.length ? (
            <ul className="mt-3 space-y-2">
              {data.weak.map((w) => (
                <li key={w.t} className="flex items-center justify-between gap-3 text-[13.5px]">
                  <span className="text-ink">{w.t}</span>
                  <span className="shrink-0 font-mono text-[12px] text-muted">{w.n}/{room.members.length}</span>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-[13.5px] text-ink-2">Every taught topic has been revised by most of the class.</p>}
        </section>
      </div>

      <section className="card mt-4 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
          <h2 className="text-[15px] font-semibold text-ink">Students</h2>
          <div className="flex gap-1">
            {(["All", "On track", "Slipping", "Inactive"] as const).map((f) => (
              <button key={f} onClick={() => setFilter(f)}
                className={clsx("h-7 rounded-lg px-2.5 text-[12.5px] font-medium", filter === f ? "bg-brand-soft text-brand-ink" : "text-muted hover:text-ink")}>
                {f}{f !== "All" && <span className="ml-1 font-mono">{counts[f]}</span>}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-[13.5px]">
            <thead className="text-[12px] text-muted">
              <tr className="border-b border-line">
                <th className="px-5 py-2 font-medium">Student</th>
                <th className="px-3 py-2 font-medium">Last {DAYS} days</th>
                <th className="px-3 py-2 text-right font-medium">This week</th>
                <th className="px-3 py-2 font-medium">Last active</th>
                <th className="px-3 py-2 font-medium">Taught topics revised</th>
                <th className="px-5 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((s) => (
                <tr key={s.email} className="border-b border-line last:border-0">
                  <td className="px-5 py-2.5 font-mono text-[13px] uppercase text-ink">{rollFromEmail(s.email)}</td>
                  <td className="px-3 py-2.5"><Spark values={s.daily} /></td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-ink">{s.week} min</td>
                  <td className="px-3 py-2.5 text-ink-2">{ago(s.last)}</td>
                  <td className="px-3 py-2.5 text-ink-2" title={s.missed.length ? `Not yet: ${s.missed.slice(0, 8).join(", ")}` : undefined}>
                    {Math.min(s.covered, data.taughtTopics.size)}/{data.taughtTopics.size}
                  </td>
                  <td className="px-5 py-2.5"><Chip tone={tone(s.status)}>{s.status}</Chip></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <p className="mt-3 text-[12px] text-muted">
        On track: studied in the last 7 days, at least 2 hours, and revised a third of the taught topics. Slipping: active but below that. Inactive: nothing logged for 7 days.
      </p>
    </Page>
  );
}

function StudentProgress() {
  const { email } = useViewer();
  const { classrooms } = useClassrooms();
  const { sessions, logs, logStudy, ready } = useAcademics();
  const rooms = classrooms.filter((c) => c.members.some((m) => m.email === email));
  const mine = logs.filter((l) => l.email === email);
  const days = lastDays(DAYS);
  const daily = days.map((d) => mine.filter((l) => l.date === d).reduce((a, l) => a + l.minutes, 0));
  const streak = (() => { let n = 0; for (let i = days.length - 1; i >= 0 && daily[i] > 0; i--) n++; return n; })();
  const [f, setF] = useState({ roomId: "", topic: "", minutes: 30 });
  const formRoom = rooms.find((r) => r.id === f.roomId) ?? rooms[0];

  if (!ready) return <Page title="My progress"><div className="h-40" /></Page>;
  if (!rooms.length)
    return (
      <Page title="My progress">
        <Empty title="You are not in a classroom yet">Your instructor adds you to a classroom with your LNMIIT email. Your progress shows up here after that.</Empty>
      </Page>
    );

  const week = daily.slice(-7).reduce((a, b) => a + b, 0);
  return (
    <Page wide title="My progress" subtitle="Your study time and the topics taught in class that you have not revised yet.">
      <NudgeBanner />
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="This week" value={`${Math.floor(week / 60)}h ${week % 60}m`} hint="study time logged" />
        <Stat label="Streak" value={`${streak} day${streak === 1 ? "" : "s"}`} hint="days in a row with study logged" />
        <Stat label="Topics revised" value={new Set(mine.map((l) => l.topic)).size} hint="across all classrooms" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <section className="card p-5">
          <h2 className="text-[15px] font-semibold text-ink">Study minutes per day</h2>
          <div className="mt-3"><Bars days={days} values={daily} /></div>
        </section>
        <section className="card p-5">
          <h2 className="text-[15px] font-semibold text-ink">Log study time</h2>
          <form
            className="mt-3 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!formRoom || !f.topic) return;
              logStudy({ email, classroomId: formRoom.id, date: today(), minutes: f.minutes, topic: f.topic, source: "self" });
              setF({ ...f, topic: "" });
            }}
          >
            <Field label="Classroom">
              <select value={formRoom?.id} onChange={(e) => setF({ ...f, roomId: e.target.value, topic: "" })} className={inputCls}>
                {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </Field>
            <Field label="Topic">
              <select value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value })} className={inputCls}>
                <option value="">Choose a topic</option>
                {syllabusTopics(formRoom?.courseCode).map((t) => <option key={t.topic} value={t.topic}>{t.topic}</option>)}
              </select>
            </Field>
            <Field label="Minutes">
              <input type="number" min={5} step={5} value={f.minutes} onChange={(e) => setF({ ...f, minutes: Number(e.target.value) || 0 })} className={inputCls} />
            </Field>
            <Button type="submit" disabled={!f.topic}>Log it</Button>
          </form>
        </section>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {rooms.map((r) => {
          const taught = sessions.filter((s) => s.classroomId === r.id && s.taught);
          const topics = [...new Set(taught.flatMap((s) => s.topics))];
          const done = new Set(mine.filter((l) => l.classroomId === r.id).map((l) => l.topic));
          const left = topics.filter((t) => !done.has(t));
          const pct = topics.length ? Math.round(((topics.length - left.length) / topics.length) * 100) : 0;
          return (
            <section key={r.id} className="card p-5">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-[15px] font-semibold text-ink">{r.name}</h2>
                <span className="font-mono text-[12px] text-muted">{r.courseCode}</span>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-sunken">
                <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-1.5 text-[12.5px] text-muted">{topics.length - left.length} of {topics.length} taught topics revised</p>
              {left.length > 0 && (
                <>
                  <p className="mt-4 text-[13px] font-medium text-ink-2">Revise next</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {left.slice(0, 8).map((t) => (
                      <button key={t} onClick={() => setF({ roomId: r.id, topic: t, minutes: f.minutes })} title="Log study for this topic">
                        <Chip tone="orange">{t}</Chip>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </section>
          );
        })}
      </div>
    </Page>
  );
}
