"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { ArrowLeft, Check, ExternalLink, FolderKanban, Plus, Trash2 } from "lucide-react";
import { COLORS, useWorkspaces, type SavedItem } from "@/lib/workspaces";
import { useCourses } from "@/lib/knowledge";
import { useApp } from "@/components/providers";
import { uid } from "@/lib/user-data";
import { Button, Chip, Empty, Field, Page, inputCls } from "@/components/ui";
import { timeAgo } from "@/lib/classrooms";

export function WorkspaceList() {
  const { role } = useApp();
  const { workspaces, ready, create } = useWorkspaces();
  const courses = useCourses();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [color, setColor] = useState(COLORS[0]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = name.trim() || courses.find((c) => c.code === code)?.title || "";
    if (!n) return;
    const w = create({ name: n, courseCode: code || undefined, color });
    router.push(`/workspaces/${w.id}`);
  };

  return (
    <Page
      title="Workspaces"
      subtitle={role === "faculty"
        ? "One place per subject or project for your notes, to-dos, links, question sets and placement work. Only you can see them."
        : "Keep each subject's notes, to-dos and links separate. Only you can see your workspaces."}
      action={!open && <Button onClick={() => setOpen(true)}><Plus className="size-4" /> New workspace</Button>}
    >
      {open && (
        <form onSubmit={submit} className="card mb-8 grid gap-4 p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end animate-rise">
          <Field label="Subject (optional)">
            <select value={code} onChange={(e) => setCode(e.target.value)} className={inputCls}>
              <option value="">Not linked to a course</option>
              {courses.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.title}</option>)}
            </select>
          </Field>
          <Field label="Name">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={courses.find((c) => c.code === code)?.title ?? "e.g. Minor project"} className={inputCls} />
          </Field>
          <div className="flex items-center gap-2">
            {COLORS.map((c) => (
              <button type="button" key={c} onClick={() => setColor(c)} aria-label="Colour" className={clsx("size-6 rounded-full ring-offset-2 ring-offset-surface", color === c && "ring-2 ring-ink")} style={{ background: c }} />
            ))}
          </div>
          <div className="flex gap-2 sm:col-span-3">
            <Button type="submit">Create</Button>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          </div>
        </form>
      )}

      {!ready ? null : workspaces.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {workspaces.map((w) => {
            const open = w.tasks.filter((t) => !t.done).length;
            return (
              <Link key={w.id} href={`/workspaces/${w.id}`} className="card group flex flex-col p-5 transition-transform hover:-translate-y-0.5">
                <span className="grid size-10 place-items-center rounded-xl text-white" style={{ background: w.color }}><FolderKanban className="size-5" /></span>
                <p className="mt-4 text-[17px] font-semibold tracking-[-0.01em] text-ink">{w.name}</p>
                <p className="font-mono text-[12px] text-muted">{w.courseCode ?? "General"}</p>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  <Chip>{open} open {open === 1 ? "task" : "tasks"}</Chip>
                  {w.items.length > 0 && <Chip tone="brand">{w.items.length} saved</Chip>}
                  {w.links.length > 0 && <Chip>{w.links.length} links</Chip>}
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <Empty title="No workspaces yet">Create one for each subject to keep its work separate.</Empty>
      )}
    </Page>
  );
}

export function WorkspaceView({ id }: { id: string }) {
  const { workspaces, ready, update, remove } = useWorkspaces();
  const courses = useCourses();
  const router = useRouter();
  const w = workspaces.find((x) => x.id === id);
  const [task, setTask] = useState("");
  const [link, setLink] = useState({ title: "", url: "" });
  const [openItem, setOpenItem] = useState<string | null>(null);
  const course = useMemo(() => courses.find((c) => c.code === w?.courseCode), [courses, w?.courseCode]);

  if (!ready) return null;
  if (!w) return <Page title="Workspace not found"><Link href="/workspaces" className="text-brand-ink underline">Back to workspaces</Link></Page>;
  const set = (fn: Parameters<typeof update>[1]) => update(w.id, fn);

  return (
    <div className="mx-auto max-w-[1080px] px-5 pb-20 pt-8 sm:px-8">
      <Link href="/workspaces" className="inline-flex items-center gap-1.5 text-[13.5px] text-muted hover:text-ink"><ArrowLeft className="size-4" /> Workspaces</Link>
      <header className="mt-5 flex flex-wrap items-center justify-between gap-4 animate-rise">
        <div className="flex items-center gap-4">
          <span className="grid size-12 place-items-center rounded-2xl text-white" style={{ background: w.color }}><FolderKanban className="size-6" /></span>
          <div>
            <h1 className="font-display text-[30px] font-semibold tracking-[-0.03em] text-ink">{w.name}</h1>
            {course ? <Link href={`/courses/${course.code.toLowerCase()}`} className="font-mono text-[12.5px] text-brand-ink hover:underline">{course.code} · {course.title}</Link> : <p className="font-mono text-[12.5px] text-muted">General</p>}
          </div>
        </div>
        <Button variant="danger" size="sm" onClick={() => { if (confirm("Delete this workspace?")) { remove(w.id); router.push("/workspaces"); } }}><Trash2 className="size-4" /> Delete</Button>
      </header>

      <div className="mt-8 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <section className="card p-5">
          <p className="text-[14px] font-semibold text-ink">Notes</p>
          <textarea
            value={w.notes}
            onChange={(e) => set((x) => ({ ...x, notes: e.target.value }))}
            placeholder="Write anything: lecture notes, ideas, what to revise…"
            className={clsx(inputCls, "mt-3 min-h-[260px] resize-y leading-relaxed")}
          />
          <p className="mt-1.5 text-[12px] text-muted">Saved automatically.</p>
        </section>

        <div className="flex flex-col gap-5">
          <section className="card p-5">
            <p className="text-[14px] font-semibold text-ink">To-do</p>
            <form onSubmit={(e) => { e.preventDefault(); if (!task.trim()) return; set((x) => ({ ...x, tasks: [...x.tasks, { id: uid(), text: task.trim(), done: false }] })); setTask(""); }} className="mt-3 flex gap-2">
              <input value={task} onChange={(e) => setTask(e.target.value)} placeholder="Add a task" className={inputCls} />
              <Button size="md" variant="secondary" type="submit" aria-label="Add task"><Plus className="size-4" /></Button>
            </form>
            <ul className="mt-3 space-y-1">
              {w.tasks.map((t) => (
                <li key={t.id} className="group flex items-center gap-3 rounded-lg px-1 py-1.5 hover:bg-sunken">
                  <button onClick={() => set((x) => ({ ...x, tasks: x.tasks.map((y) => (y.id === t.id ? { ...y, done: !y.done } : y)) }))}
                    className={clsx("grid size-5 shrink-0 place-items-center rounded-md border", t.done ? "border-brand bg-brand text-white" : "border-line-strong")} aria-label="Toggle">
                    {t.done && <Check className="size-3.5" />}
                  </button>
                  <span className={clsx("flex-1 text-[14px]", t.done ? "text-muted line-through" : "text-ink")}>{t.text}</span>
                  <button onClick={() => set((x) => ({ ...x, tasks: x.tasks.filter((y) => y.id !== t.id) }))} className="opacity-0 group-hover:opacity-100" aria-label="Remove"><Trash2 className="size-4 text-muted" /></button>
                </li>
              ))}
            </ul>
          </section>

          <section className="card p-5">
            <p className="text-[14px] font-semibold text-ink">Links and resources</p>
            <form onSubmit={(e) => { e.preventDefault(); if (!link.url.trim()) return; const url = /^https?:\/\//.test(link.url) ? link.url.trim() : `https://${link.url.trim()}`; set((x) => ({ ...x, links: [...x.links, { id: uid(), title: link.title.trim() || url, url }] })); setLink({ title: "", url: "" }); }} className="mt-3 grid gap-2">
              <input value={link.title} onChange={(e) => setLink({ ...link, title: e.target.value })} placeholder="Title" className={inputCls} />
              <div className="flex gap-2">
                <input value={link.url} onChange={(e) => setLink({ ...link, url: e.target.value })} placeholder="https://" className={inputCls} />
                <Button variant="secondary" type="submit" aria-label="Add link"><Plus className="size-4" /></Button>
              </div>
            </form>
            <ul className="mt-3 space-y-1">
              {w.links.map((l) => (
                <li key={l.id} className="group flex items-center gap-2 rounded-lg px-1 py-1.5 hover:bg-sunken">
                  <ExternalLink className="size-4 text-muted" />
                  <a href={l.url} target="_blank" rel="noreferrer" className="flex-1 truncate text-[14px] text-brand-ink hover:underline">{l.title}</a>
                  <button onClick={() => set((x) => ({ ...x, links: x.links.filter((y) => y.id !== l.id) }))} className="opacity-0 group-hover:opacity-100" aria-label="Remove"><Trash2 className="size-4 text-muted" /></button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      <section className="mt-5 card p-5">
        <p className="text-[14px] font-semibold text-ink">Saved here</p>
        <p className="text-[13px] text-muted">Question sets from the teaching studio and placement assistant land here when you save them.</p>
        {w.items.length ? (
          <ul className="mt-4 divide-y divide-line">
            {w.items.map((it) => <SavedRow key={it.id} item={it} open={openItem === it.id} onToggle={() => setOpenItem(openItem === it.id ? null : it.id)} onRemove={() => set((x) => ({ ...x, items: x.items.filter((y) => y.id !== it.id) }))} />)}
          </ul>
        ) : <p className="mt-4 text-[14px] text-ink-2">Nothing saved yet.</p>}
      </section>
    </div>
  );
}

function SavedRow({ item, open, onToggle, onRemove }: { item: SavedItem; open: boolean; onToggle: () => void; onRemove: () => void }) {
  const label = { questions: "Question set", placement: "Placement questions", note: "Note" }[item.kind];
  return (
    <li className="py-3">
      <div className="flex items-center gap-3">
        <button onClick={onToggle} className="flex-1 text-left">
          <p className="text-[14.5px] font-medium text-ink">{item.title}</p>
          <p className="text-[12.5px] text-muted">{label} · {timeAgo(item.createdAt)}</p>
        </button>
        <Button size="sm" variant="ghost" onClick={() => navigator.clipboard?.writeText(item.body)}>Copy</Button>
        <button onClick={onRemove} aria-label="Remove"><Trash2 className="size-4 text-muted hover:text-orange" /></button>
      </div>
      {open && <pre className="mt-3 max-h-[420px] overflow-auto whitespace-pre-wrap rounded-xl bg-sunken p-4 font-sans text-[13.5px] leading-relaxed text-ink">{item.body}</pre>}
    </li>
  );
}

/** "Save to workspace" control used by the teaching studio and placement assistant. */
export function SaveToWorkspace({ title, body, kind }: { title: string; body: string; kind: SavedItem["kind"] }) {
  const { workspaces, saveItem } = useWorkspaces();
  const [to, setTo] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  const target = to || workspaces[0]?.id || "";
  if (!workspaces.length) return <Link href="/workspaces" className="text-[13px] text-brand-ink underline">Create a workspace to save this</Link>;
  return (
    <div className="flex items-center gap-2">
      <select value={target} onChange={(e) => { setTo(e.target.value); setSaved(null); }} className={clsx(inputCls, "w-auto py-1 text-[13px]")}>
        {workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
      </select>
      {saved === target ? (
        <Link href={`/workspaces/${target}`} className="inline-flex h-8 items-center gap-1 text-[13px] font-medium text-brand-ink"><Check className="size-4" /> Saved, open</Link>
      ) : (
        <Button size="sm" variant="secondary" onClick={() => { saveItem(target, { kind, title, body }); setSaved(target); }}>Save to workspace</Button>
      )}
    </div>
  );
}
