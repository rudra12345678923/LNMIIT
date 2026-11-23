"use client";

import clsx from "clsx";
import { ArrowLeft, CalendarClock, Download, FileText, Link2, ListTodo, MessageSquareText, Paperclip, Send, Trash2, TrendingUp } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { useApp } from "@/components/providers";
import { addDays, useAcademics, ymd } from "@/lib/academics";
import { getFaculty } from "@/lib/faculty";
import { useMentoring, type ConnectionItem, type ItemKind } from "@/lib/mentoring";
import { Button, Chip, Empty, Page, Tabs, inputCls } from "@/components/ui";
import { agoDays, menteeProgress } from "@/components/mentoring-stats";

// The shared space between a mentor and a student: files, notes, links,
// tasks with due dates, the student's progress updates, and a progress card.

const MAX_FILE = 2 * 1024 * 1024; // kept in the browser for now

export function ConnectionPage({ id }: { id: string }) {
  const { role, email } = useApp();
  const m = useMentoring();
  const r = m.requests.find((x) => x.id === id);
  const f = r && getFaculty(r.facultyId);
  const allowed = r && (role === "student" ? r.studentEmail === email : m.claims[email] === r.facultyId);

  if (!m.ready) return <Page title="Mentoring"><div className="h-40" /></Page>;
  if (!r || !f || !allowed)
    return <Page title="Mentoring"><Empty title="This space isn't yours">Only the student and the faculty member in a mentoring connection can open it.</Empty></Page>;
  if (r.status !== "accepted")
    return <Page title={f.name}><Empty title={r.status === "pending" ? "Waiting for a reply" : "This request was declined"}>{r.status === "pending" ? `${f.name} has your request for ${r.interest}. You'll get a notification when they reply.` : "You can reach out to another faculty member from Find a mentor."}</Empty></Page>;

  const me = role === "student" ? "student" : "faculty";
  const student = r.studentEmail.split("@")[0].toUpperCase();
  return (
    <Page
      wide
      eyebrow={r.interest}
      title={role === "student" ? f.name : student}
      subtitle={role === "student" ? `${f.designation}, ${f.department}. Your mentor since ${new Date(r.respondedAt ?? r.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}.` : `Your mentee since ${new Date(r.respondedAt ?? r.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}. Share material, set tasks and follow their progress.`}
      action={<Link href={role === "student" ? "/mentors" : "/mentoring"} className="inline-flex items-center gap-1.5 text-[13.5px] text-muted hover:text-ink"><ArrowLeft className="size-4" /> {role === "student" ? "My mentors" : "All mentees"}</Link>}
    >
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-4">
          {r.message && (
            <div className="rounded-2xl bg-sunken px-4 py-3 text-[13.5px] text-ink-2">
              <span className="font-medium text-ink">{student}&apos;s request:</span> {r.message}
              {r.reply && <span className="mt-1 block"><span className="font-medium text-ink">{f.name.split(" ")[0]}:</span> {r.reply}</span>}
            </div>
          )}
          <Composer requestId={r.id} by={me} />
          <Feed requestId={r.id} />
        </div>
        <aside className="space-y-4 lg:sticky lg:top-6">
          <ProgressCard requestId={r.id} />
          <TaskList requestId={r.id} />
        </aside>
      </div>
    </Page>
  );
}

type Mode = "note" | "file" | "link" | "task" | "update";

function Composer({ requestId, by }: { requestId: string; by: "student" | "faculty" }) {
  const { addItem } = useMentoring();
  const modes: { id: Mode; label: string }[] = by === "faculty"
    ? [{ id: "note", label: "Note" }, { id: "file", label: "File" }, { id: "link", label: "Link" }, { id: "task", label: "Task" }]
    : [{ id: "update", label: "Progress update" }, { id: "note", label: "Message" }, { id: "file", label: "File" }, { id: "link", label: "Link" }];
  const [mode, setMode] = useState<Mode>(modes[0].id);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [due, setDue] = useState(ymd(addDays(new Date(), 7)));
  const [file, setFile] = useState<ConnectionItem["file"]>();
  const [err, setErr] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const ready = mode === "file" ? !!file : mode === "link" ? /^https?:\/\/\S+/.test(body) : (title.trim() || body.trim());
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    const t = title.trim() || (mode === "file" ? file!.name : mode === "link" ? body.replace(/^https?:\/\//, "").slice(0, 60) : mode === "update" ? `Update, ${new Date().toLocaleDateString(undefined, { day: "numeric", month: "short" })}` : body.trim().split("\n")[0].slice(0, 70));
    addItem({ requestId, by, kind: mode as ItemKind, title: t, body: body.trim(), file: mode === "file" ? file : undefined, due: mode === "task" ? due : undefined, done: mode === "task" ? false : undefined });
    setTitle(""); setBody(""); setFile(undefined); setErr("");
  }

  return (
    <form onSubmit={submit} className="card space-y-3 p-4">
      <Tabs value={mode} onChange={(v) => { setMode(v); setErr(""); }} items={modes} />
      {(mode === "task" || mode === "file" || mode === "link") && (
        <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={mode === "task" ? "Task, e.g. Read chapter 3 and summarise it" : "Title (optional)"} />
      )}
      {mode === "link" && <input className={inputCls} value={body} onChange={(e) => setBody(e.target.value)} placeholder="https://…" />}
      {mode !== "link" && (
        <textarea rows={mode === "update" ? 4 : 3} className={inputCls} value={body} onChange={(e) => setBody(e.target.value)}
          placeholder={mode === "update" ? "What did you get done, what's next, where are you stuck?" : mode === "task" ? "Details (optional)" : mode === "file" ? "A line about the file (optional)" : "Write a message…"} />
      )}
      {mode === "file" && (
        <div className="flex items-center gap-3">
          <input ref={fileRef} type="file" hidden onChange={(e) => {
            const f = e.target.files?.[0]; e.target.value = "";
            if (!f) return;
            if (f.size > MAX_FILE) return setErr("Files up to 2 MB for now. For bigger files, share a Drive link.");
            const rd = new FileReader();
            rd.onload = () => { setFile({ name: f.name, size: f.size, type: f.type, dataUrl: String(rd.result) }); setErr(""); };
            rd.readAsDataURL(f);
          }} />
          <Button type="button" size="sm" variant="secondary" onClick={() => fileRef.current?.click()}><Paperclip className="size-4" /> {file ? "Change file" : "Choose file"}</Button>
          {file && <span className="truncate text-[13px] text-ink-2">{file.name} · {Math.ceil(file.size / 1024)} KB</span>}
        </div>
      )}
      {mode === "task" && (
        <label className="flex items-center gap-2 text-[13px] text-ink-2">Due <input type="date" className={clsx(inputCls, "h-9 w-auto py-1")} value={due} onChange={(e) => setDue(e.target.value)} /></label>
      )}
      {err && <p className="text-[13px] text-orange">{err}</p>}
      <div className="flex justify-end"><Button size="sm" type="submit" disabled={!ready}><Send className="size-4" /> {mode === "task" ? "Assign task" : mode === "update" ? "Post update" : "Share"}</Button></div>
    </form>
  );
}

const ICON: Record<ItemKind, typeof FileText> = { note: MessageSquareText, file: FileText, link: Link2, task: ListTodo, update: TrendingUp };

function Feed({ requestId }: { requestId: string }) {
  const { role } = useApp();
  const { items, removeItem } = useMentoring();
  const list = items.filter((i) => i.requestId === requestId && i.kind !== "task").sort((a, b) => b.createdAt - a.createdAt);
  if (!list.length) return <p className="px-1 text-[13.5px] text-muted">Nothing shared yet.</p>;
  return (
    <ol className="space-y-3">
      {list.map((i) => {
        const Icon = ICON[i.kind];
        const mine = (role === "student") === (i.by === "student");
        return (
          <li key={i.id} className={clsx("card p-4", i.kind === "update" && "border-l-4 border-l-brand")}>
            <div className="flex items-start gap-3">
              <span className={clsx("grid size-8 shrink-0 place-items-center rounded-lg", i.by === "faculty" ? "bg-brand-soft text-brand-ink" : "bg-orange/10 text-orange")}><Icon className="size-4" /></span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-[14px] font-medium text-ink">{i.title}</p>
                  <span className="text-[11.5px] text-muted">{i.by === "faculty" ? "Mentor" : "Student"} · {agoDays(i.createdAt)}</span>
                </div>
                {i.kind === "link" ? (
                  <a href={i.body} target="_blank" rel="noreferrer noopener" className="mt-0.5 block truncate text-[13px] text-brand-ink hover:underline">{i.body}</a>
                ) : i.body && <p className="mt-1 whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink-2">{i.body}</p>}
                {i.file && (
                  <a href={i.file.dataUrl} download={i.file.name} className="mt-2 inline-flex items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-[13px] text-ink hover:bg-sunken">
                    <Download className="size-4 text-muted" /> {i.file.name} <span className="text-muted">{Math.ceil(i.file.size / 1024)} KB</span>
                  </a>
                )}
              </div>
              {mine && <button onClick={() => removeItem(i.id)} aria-label="Delete" className="text-muted hover:text-orange"><Trash2 className="size-4" /></button>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function TaskList({ requestId }: { requestId: string }) {
  const { role } = useApp();
  const { items, toggleTask, removeItem } = useMentoring();
  const tasks = items.filter((i) => i.requestId === requestId && i.kind === "task").sort((a, b) => Number(a.done) - Number(b.done) || (a.due ?? "").localeCompare(b.due ?? ""));
  const today = ymd(new Date());
  return (
    <section className="card p-5">
      <h2 className="text-[15px] font-semibold text-ink">Tasks</h2>
      {tasks.length ? (
        <ul className="mt-3 space-y-2.5">
          {tasks.map((t) => (
            <li key={t.id} className="flex items-start gap-2.5">
              <input type="checkbox" checked={!!t.done} onChange={() => toggleTask(t.id)} className="mt-1 size-4 accent-[var(--brand)]" aria-label={`Mark ${t.title} done`} />
              <div className="min-w-0 flex-1">
                <p className={clsx("text-[13.5px] leading-snug", t.done ? "text-muted line-through" : "text-ink")}>{t.title}</p>
                {t.body && !t.done && <p className="text-[12.5px] text-muted">{t.body}</p>}
                {t.due && <p className={clsx("mt-0.5 flex items-center gap-1 text-[11.5px]", !t.done && t.due < today ? "text-orange" : "text-muted")}><CalendarClock className="size-3" /> {t.done ? "Done" : t.due < today ? "Overdue" : "Due"} {new Date(t.due).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</p>}
              </div>
              {role === "faculty" && <button onClick={() => removeItem(t.id)} aria-label="Delete task" className="text-muted hover:text-orange"><Trash2 className="size-3.5" /></button>}
            </li>
          ))}
        </ul>
      ) : <p className="mt-2 text-[13px] text-ink-2">{role === "faculty" ? "Set a task with the Task tab." : "Your mentor hasn't set any tasks yet."}</p>}
    </section>
  );
}

function ProgressCard({ requestId }: { requestId: string }) {
  const { requests, items } = useMentoring();
  const { logs } = useAcademics();
  const r = requests.find((x) => x.id === requestId)!;
  const p = menteeProgress(r, items, logs);
  const days = Array.from({ length: 14 }, (_, i) => ymd(addDays(new Date(), i - 13)));
  const daily = days.map((d) => logs.filter((l) => l.email === r.studentEmail && l.date === d).reduce((a, l) => a + l.minutes, 0));
  const max = Math.max(30, ...daily);
  return (
    <section className="card p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-semibold text-ink">Progress</h2>
        <Chip tone={p.status === "Active" ? "green" : p.status === "Behind" ? "orange" : "neutral"}>{p.status}</Chip>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-sunken"><div className="h-full rounded-full bg-brand" style={{ width: `${p.tasks ? (p.done / p.tasks) * 100 : 0}%` }} /></div>
      <p className="mt-1.5 text-[12.5px] text-muted">{p.done} of {p.tasks} tasks done{p.overdue ? `, ${p.overdue} overdue` : ""}</p>
      <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-sunken py-2"><dt className="text-[11px] text-muted">Study, 7 days</dt><dd className="font-mono text-[14px] text-ink">{p.week}m</dd></div>
        <div className="rounded-xl bg-sunken py-2"><dt className="text-[11px] text-muted">Updates</dt><dd className="font-mono text-[14px] text-ink">{p.updates}</dd></div>
        <div className="rounded-xl bg-sunken py-2"><dt className="text-[11px] text-muted">Last active</dt><dd className="text-[12.5px] text-ink">{agoDays(p.last)}</dd></div>
      </dl>
      <p className="mt-4 text-[12px] text-muted">Study minutes, last 14 days</p>
      <div className="mt-1.5 flex h-12 items-end gap-[3px]" aria-label="Study minutes per day">
        {daily.map((v, i) => <span key={i} title={`${days[i]}: ${v} min`} className={clsx("flex-1 rounded-sm", v ? "bg-brand" : "bg-line")} style={{ height: `${Math.max(v ? (v / max) * 100 : 6, 6)}%` }} />)}
      </div>
    </section>
  );
}
