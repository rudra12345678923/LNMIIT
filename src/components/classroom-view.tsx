"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { FileText, Loader2, Network, Paperclip, X } from "lucide-react";
import clsx from "clsx";
import { useApp } from "@/components/providers";
import { ALLOWED_DOMAIN, parseEmails, rollFromEmail, timeAgo, useClassrooms } from "@/lib/classrooms";
import { getCif, useKnowledge } from "@/lib/knowledge";
import type { Classroom, ClassroomPost, PostAttachment } from "@/lib/types";

export function ClassroomView({ id }: { id: string }) {
  const { role, email } = useApp();
  const { classrooms, ready } = useClassrooms();
  useKnowledge(); // re-render when a shared CIF lands in the graph
  const [tab, setTab] = useState<"stream" | "people">("stream");

  if (!ready) return null;
  const room = classrooms.find((c) => c.id === id);
  const isOwner = !!room && role === "faculty" && room.owner === email;
  const isMember = !!room && room.members.some((m) => m.email === email);

  if (!room || (!isOwner && !isMember)) {
    return (
      <div className="mx-auto max-w-[620px] px-5 pt-[18vh] text-center sm:px-8">
        <p className="text-[24px] font-semibold tracking-[-0.02em] text-ink">You don&apos;t have access to this classroom.</p>
        <p className="mt-2 text-[14.5px] text-muted">
          Only students added by the instructor can open it. You&apos;re signed in as <span className="font-mono text-[13px] text-ink-2">{email}</span>.
        </p>
        <Link href="/classrooms" className="mt-5 inline-block text-[14px] text-brand-ink underline underline-offset-4">Back to classrooms</Link>
      </div>
    );
  }

  const cif = room.courseCode ? getCif(room.courseCode) : undefined;

  return (
    <div className="mx-auto max-w-[920px] px-5 pb-24 pt-8 sm:px-8">
      <Link href="/classrooms" className="text-[13px] text-muted hover:text-ink">← Classrooms</Link>

      <header className="mt-8 pb-6 animate-rise">
        <p className="font-mono text-[12px] text-brand-ink">{room.courseCode ?? "General"}</p>
        <h1 className="mt-1.5 font-display text-[34px] font-semibold leading-tight tracking-[-0.03em] sm:text-[42px]">{room.name}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-[13.5px] text-muted">
          <span>{room.section}</span>
          <span>{room.members.length} {room.members.length === 1 ? "student" : "students"}</span>
          <span>Instructor: <span className="font-mono text-[12.5px]">{room.owner}</span></span>
          {cif && (
            <Link href={`/courses/${cif.code}`} className="text-brand-ink underline decoration-brand/40 underline-offset-4 hover:decoration-brand">
              Course form
            </Link>
          )}
        </div>
      </header>

      <div className="flex gap-6 border-b border-line">
        {(["stream", "people"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={clsx("-mb-px border-b-2 py-3 text-[14px] capitalize transition-colors", tab === t ? "border-orange text-ink" : "border-transparent text-muted hover:text-ink")}
          >
            {t === "people" ? `People · ${room.members.length}` : "Stream"}
          </button>
        ))}
      </div>

      <div key={tab} className="animate-rise">
        {tab === "stream" ? <Stream room={room} canPost={isOwner} /> : <People room={room} canManage={isOwner} />}
      </div>
    </div>
  );
}

function Stream({ room, canPost }: { room: Classroom; canPost: boolean }) {
  const { email } = useApp();
  const { post, linkCourse } = useClassrooms();
  const { setKnowledge } = useKnowledge();
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() && !file) return;
    setError("");
    let attachment: PostAttachment | undefined;
    if (file) {
      setBusy(true);
      try {
        // Every shared file goes through the ingest endpoint: if it is a CIF,
        // it lands in the knowledge graph and is linked to this classroom.
        const form = new FormData();
        form.append("file", file);
        form.append("classroomId", room.id);
        form.append("classroomName", room.name);
        form.append("by", email);
        const r = await fetch("/api/knowledge/ingest", { method: "POST", body: form });
        const data = await r.json();
        if (!r.ok) throw new Error(data.error ?? "Upload failed");
        attachment = { name: file.name, size: file.size };
        if (data.result?.isCif) {
          attachment.cif = { code: data.result.code, title: data.result.title, updated: data.result.updated, extractor: data.result.extractor, warnings: data.result.warnings };
          if (data.knowledge) setKnowledge(data.knowledge);
          linkCourse(room.id, data.result.code);
        }
      } catch (err) {
        setError((err as Error).message);
        setBusy(false);
        return;
      }
      setBusy(false);
    }
    const body = text.trim() || (attachment?.cif ? `Course Information Form for ${attachment.cif.title}.` : `Shared ${file!.name}`);
    post(room.id, email, body, attachment);
    setText("");
    setFile(null);
  }

  return (
    <div className="pt-6">
      {canPost && (
        <form
          onSubmit={submit}
          className="mb-8 card p-3 transition-colors focus-within:border-brand focus-within:ring-[3px] focus-within:ring-brand/15"
        >
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            placeholder="Share an announcement or a file with the class"
            className="w-full resize-none bg-transparent px-1 text-[15px] leading-6 text-ink outline-none placeholder:text-muted"
          />
          {file && (
            <div className="mb-2 flex w-fit items-center gap-2 rounded-xl bg-sunken py-1.5 pl-2.5 pr-1.5 text-[13px] text-ink-2">
              <FileText className="size-4 text-brand-ink" />
              <span className="max-w-[260px] truncate">{file.name}</span>
              <span className="text-muted">{Math.max(1, Math.round(file.size / 1024))} KB</span>
              {!busy && (
                <button type="button" onClick={() => setFile(null)} aria-label="Remove file" className="grid size-6 place-items-center rounded-lg hover:bg-surface">
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          )}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <input
                ref={fileInput}
                type="file"
                accept=".pdf,.docx,.txt,.md"
                className="hidden"
                onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ""; }}
              />
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                disabled={busy}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-[13px] font-medium text-ink-2 transition-colors hover:bg-sunken disabled:opacity-40"
              >
                <Paperclip className="size-4" /> Attach
              </button>
              <span className="hidden text-[12px] text-muted sm:inline">CIFs are added to the knowledge graph automatically</span>
            </div>
            <button disabled={busy || (!text.trim() && !file)} className="inline-flex h-9 items-center gap-2 rounded-xl bg-brand px-4 text-[13.5px] font-medium text-white transition-opacity disabled:opacity-30">
              {busy && <Loader2 className="size-3.5 animate-spin" />}
              {busy ? "Reading file" : "Post"}
            </button>
          </div>
          {error && <p className="mt-2 px-1 text-[13px] text-orange">{error}</p>}
        </form>
      )}
      {room.posts.length ? (
        <ol>
          {room.posts.map((p) => (
            <li key={p.id} className="card mb-3 p-4 sm:p-5">
              <p className="flex items-baseline justify-between gap-4 text-[12.5px]">
                <span className="font-mono text-ink-2">{rollFromEmail(p.author)}</span>
                <span className="font-mono text-muted">{timeAgo(p.createdAt)}</span>
              </p>
              <p className="mt-1.5 max-w-[68ch] whitespace-pre-wrap text-[15px] leading-relaxed text-ink">{p.text}</p>
              {p.attachment && <Attachment a={p.attachment} />}
            </li>
          ))}
        </ol>
      ) : (
        <p className="py-10 text-center text-[14px] text-muted">No announcements yet.</p>
      )}
    </div>
  );
}

function People({ room, canManage }: { room: Classroom; canManage: boolean }) {
  const { addMembers, removeMember } = useClassrooms();
  const [input, setInput] = useState("");
  const [result, setResult] = useState<ReturnType<typeof parseEmails> | null>(null);

  function add(e: React.FormEvent) {
    e.preventDefault();
    const r = parseEmails(input, room.members.map((m) => m.email), room.owner);
    if (r.valid.length) addMembers(room.id, r.valid);
    setResult(r);
    setInput(r.invalid.join(", "));
  }

  return (
    <div className="pt-6">
      {canManage && (
        <form onSubmit={add} className="mb-8">
          <label className="label" htmlFor="add-members">Add students</label>
          <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
            <input
              id="add-members"
              value={input}
              onChange={(e) => { setInput(e.target.value); setResult(null); }}
              placeholder={`roll@${ALLOWED_DOMAIN}, separate several with commas`}
              className="h-10 flex-1 rounded-xl border border-line-strong bg-surface px-3 font-mono text-[13.5px] text-ink outline-none transition-colors placeholder:font-sans placeholder:text-muted focus:border-brand focus:ring-[3px] focus:ring-brand/15"
            />
            <button disabled={!input.trim()} className="h-10 rounded-xl bg-brand px-4 text-[14px] font-medium text-white transition-opacity disabled:opacity-30">Add</button>
          </div>
          <p className="mt-2 text-[12.5px] text-muted">Only @{ALLOWED_DOMAIN} addresses can be added.</p>
          {result && (
            <div className="mt-3 space-y-1 text-[13px]">
              {result.valid.length > 0 && <p className="text-emerald-700 dark:text-emerald-400">Added {result.valid.length} {result.valid.length === 1 ? "student" : "students"}.</p>}
              {result.already.length > 0 && <p className="text-muted">Already in the classroom: {result.already.join(", ")}</p>}
              {result.invalid.length > 0 && (
                <p className="text-orange">Not an LNMIIT address, so not added: {result.invalid.join(", ")}</p>
              )}
            </div>
          )}
        </form>
      )}

      <div className="flex items-baseline justify-between border-b border-line pb-2">
        <span className="label">Students</span>
        <span className="font-mono text-[11px] text-muted">{room.members.length}</span>
      </div>
      {room.members.length ? (
        <ul>
          {room.members.map((m) => (
            <li key={m.email} className="group flex items-center justify-between gap-4 border-b border-line px-1 py-3">
              <div className="min-w-0">
                <p className="font-mono text-[13.5px] text-ink">{rollFromEmail(m.email)}</p>
                <p className="truncate text-[12.5px] text-muted">{m.email}</p>
              </div>
              <div className="flex items-center gap-5">
                <span className="hidden font-mono text-[11.5px] text-muted sm:inline">added {timeAgo(m.addedAt)}</span>
                {canManage && (
                  <button onClick={() => removeMember(room.id, m.email)} className="text-[13px] text-muted transition-colors hover:text-orange">
                    Remove
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-10 text-center text-[14px] text-muted">No students yet{canManage ? ". Add them above." : "."}</p>
      )}
    </div>
  );
}

function Attachment({ a }: { a: NonNullable<ClassroomPost["attachment"]> }) {
  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-line">
      <div className="flex items-center gap-3 bg-sunken px-3.5 py-2.5">
        <FileText className="size-4 shrink-0 text-brand-ink" />
        <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-ink">{a.name}</span>
        <span className="text-[12px] text-muted">{Math.max(1, Math.round(a.size / 1024))} KB</span>
      </div>
      {a.cif && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3.5 py-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-2.5 py-1 text-[12px] font-medium text-brand-ink">
            <Network className="size-3.5" /> {a.cif.updated ? "Updated in" : "Added to"} the knowledge graph
          </span>
          <Link href={`/courses/${a.cif.code}`} className="text-[13px] text-ink-2 hover:text-ink">
            <span className="font-mono text-brand-ink">{a.cif.code}</span> {a.cif.title}
          </Link>
          <Link href={`/knowledge?focus=courses/${a.cif.code.toLowerCase()}`} className="text-[13px] text-muted underline underline-offset-4 hover:text-ink">
            View in graph
          </Link>
          {a.cif.warnings.length > 0 && <p className="w-full text-[12.5px] text-orange">{a.cif.warnings.join(" ")}</p>}
        </div>
      )}
    </div>
  );
}
