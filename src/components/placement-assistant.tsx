"use client";

import clsx from "clsx";
import { Copy, FileUp, Loader2, Pencil, Plus, Sparkles, Trash2, X } from "lucide-react";
import { useRef, useState } from "react";
import { uid, useUserState } from "@/lib/user-data";
import { PCATS, type PlacementDrive, type PlacementResponse, type StudentPlan } from "@/lib/generators";
import { Button, Chip, Empty, Field, Page, RoleOnly, Tabs, inputCls } from "@/components/ui";
import { SaveToWorkspace } from "@/components/workspaces";

// Placement assistant (faculty only). Keep a library of questions from past
// placement drives, then generate a tailored practice set for each student
// from the job description and their resume.

const ROLES = ["Software Development Engineer", "Frontend Developer", "Backend Developer", "Data Analyst", "Data Scientist / ML Engineer", "DevOps / Cloud Engineer", "Embedded / VLSI Engineer", "Business Analyst"];

const SAMPLE_DRIVES: Omit<PlacementDrive, "id" | "createdAt">[] = [
  {
    company: "Sample: product company",
    role: "Software Development Engineer",
    year: "2025",
    notes: "Demo paper so the page has something to work with. Replace with real papers from the placement cell.",
    questions: [
      "Given an array of integers and a target k, return the length of the longest subarray whose sum is at most k. n up to 1e5.",
      "Find the number of connected components in an undirected graph given as an edge list.",
      "Given a string, return the length of the longest substring without repeating characters.",
      "Design an LRU cache with O(1) get and put.",
      "What is the difference between a process and a thread? When would you prefer threads?",
      "Explain database indexing. Why can too many indexes slow down writes?",
      "A train 240 m long passes a pole in 12 seconds. How long will it take to pass a platform 360 m long?",
    ].join("\n"),
  },
  {
    company: "Sample: analytics firm",
    role: "Data Analyst",
    year: "2025",
    notes: "Demo paper.",
    questions: [
      "Write a SQL query to find the second highest salary in each department.",
      "Explain the difference between INNER JOIN and LEFT JOIN with an example.",
      "A dataset has 20% missing values in one column. How would you handle it?",
      "What is the difference between mean and median, and when is the median a better summary?",
      "If the probability of rain on any day is 0.3, what is the probability it rains on exactly 2 of the next 3 days?",
    ].join("\n"),
  },
];

export function PlacementAssistant() {
  return (
    <RoleOnly role="faculty">
      <Assistant />
    </RoleOnly>
  );
}

function Assistant() {
  const [tab, setTab] = useState<"generate" | "drives">("generate");
  const [drives, setDrives, ready] = useUserState<PlacementDrive[]>("placement-drives", () => SAMPLE_DRIVES.map((d) => ({ ...d, id: uid(), createdAt: Date.now() })));
  return (
    <Page
      wide
      eyebrow="Teaching"
      title="Placement assistant"
      subtitle="Attach questions from previous placement drives, add the job description and students' resumes, and get a practice set for each student modelled on past OAs."
      action={<Tabs value={tab} onChange={setTab} items={[{ id: "generate", label: "Prepare students" }, { id: "drives", label: "Previous drives", count: drives.length }]} />}
    >
      {!ready ? <div className="h-40" /> : tab === "generate" ? <Generate drives={drives} onDrives={() => setTab("drives")} /> : <Drives drives={drives} setDrives={setDrives} />}
    </Page>
  );
}

async function readFile(f: File): Promise<{ name: string; text: string }> {
  const fd = new FormData();
  fd.append("file", f);
  const r = await fetch("/api/extract-text", { method: "POST", body: fd });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error ?? `Could not read ${f.name}`);
  return { name: f.name.replace(/\.[^.]+$/, ""), text: j.text };
}

function UploadButton({ label, multiple, onFiles }: { label: string; multiple?: boolean; onFiles: (files: File[]) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={ref} type="file" hidden multiple={multiple} accept=".pdf,.docx,.txt,.md" onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = ""; }} />
      <Button type="button" size="sm" variant="secondary" onClick={() => ref.current?.click()}><FileUp className="size-4" /> {label}</Button>
    </>
  );
}

// ---------------- drives ----------------
function Drives({ drives, setDrives }: { drives: PlacementDrive[]; setDrives: (fn: (d: PlacementDrive[]) => PlacementDrive[]) => void }) {
  const [editing, setEditing] = useState<PlacementDrive | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const blank = (): PlacementDrive => ({ id: uid(), company: "", role: ROLES[0], year: String(new Date().getFullYear()), questions: "", notes: "", createdAt: Date.now() });
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1.1fr]">
      <div className="space-y-3">
        {drives.map((d) => (
          <div key={d.id} className={clsx("card p-5", editing?.id === d.id && "ring-2 ring-brand/40")}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[15px] font-semibold text-ink">{d.company}</h3>
                <p className="text-[13px] text-ink-2">{d.role} · {d.year}</p>
              </div>
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => setEditing(d)} aria-label="Edit"><Pencil className="size-4" /></Button>
                <Button size="sm" variant="danger" onClick={() => setDrives((l) => l.filter((x) => x.id !== d.id))} aria-label="Delete"><Trash2 className="size-4" /></Button>
              </div>
            </div>
            <p className="mt-2 text-[12.5px] text-muted">{d.questions.split("\n").filter((l) => l.trim()).length} questions{d.notes ? ` · ${d.notes}` : ""}</p>
          </div>
        ))}
        <Button variant="secondary" onClick={() => setEditing(blank())}><Plus className="size-4" /> Add a previous drive</Button>
      </div>
      {editing ? (
        <form
          className="card space-y-4 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!editing.company.trim() || !editing.questions.trim()) return;
            setDrives((l) => (l.some((x) => x.id === editing.id) ? l.map((x) => (x.id === editing.id ? editing : x)) : [editing, ...l]));
            setEditing(null);
          }}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-[15px] font-semibold text-ink">Previous drive</h3>
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(null)} aria-label="Close"><X className="size-4" /></Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_90px]">
            <Field label="Company"><input className={inputCls} value={editing.company} onChange={(e) => setEditing({ ...editing, company: e.target.value })} /></Field>
            <Field label="Role">
              <input className={inputCls} list="roles" value={editing.role} onChange={(e) => setEditing({ ...editing, role: e.target.value })} />
              <datalist id="roles">{ROLES.map((r) => <option key={r} value={r} />)}</datalist>
            </Field>
            <Field label="Year"><input className={inputCls} value={editing.year} onChange={(e) => setEditing({ ...editing, year: e.target.value })} /></Field>
          </div>
          <Field label="Questions asked" hint="One per line. OA coding, aptitude, technical and HR questions all help.">
            <textarea rows={10} className={clsx(inputCls, "font-mono text-[13px]")} value={editing.questions} onChange={(e) => setEditing({ ...editing, questions: e.target.value })} />
          </Field>
          <div className="flex items-center gap-3">
            <UploadButton label={busy ? "Reading…" : "Import from file"} onFiles={async ([f]) => {
              if (!f) return;
              setBusy(true); setErr("");
              try { const { text } = await readFile(f); setEditing((e) => e && { ...e, questions: (e.questions ? e.questions + "\n" : "") + text }); }
              catch (x) { setErr((x as Error).message); }
              finally { setBusy(false); }
            }} />
            {err && <span className="text-[13px] text-orange">{err}</span>}
          </div>
          <Field label="Notes"><input className={inputCls} value={editing.notes} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} placeholder="e.g. 90-minute OA on HackerRank, 3 coding + 20 MCQ" /></Field>
          <Button type="submit" disabled={!editing.company.trim() || !editing.questions.trim()}>Save drive</Button>
        </form>
      ) : (
        <div className="panel flex items-center justify-center p-8 text-center text-[14px] text-ink-2">
          Collect papers from seniors and the placement cell. Generated questions follow the style and difficulty of these drives.
        </div>
      )}
    </div>
  );
}

// ---------------- generate ----------------
export function planText(role: string, s: StudentPlan) {
  return [
    `${s.student}: ${role}`,
    s.matched_skills.length ? `Matches: ${s.matched_skills.join(", ")}` : "",
    s.gaps.length ? `Gaps: ${s.gaps.join(", ")}` : "",
    s.focus,
    "",
    ...s.questions.map((q, i) => `${i + 1}. [${q.category} · ${q.difficulty}] ${q.question}\n   Why: ${q.why} (based on ${q.based_on})`),
  ].filter((l) => l !== undefined).join("\n");
}

function Generate({ drives, onDrives }: { drives: PlacementDrive[]; onDrives: () => void }) {
  const [role, setRole] = useState(ROLES[0]);
  const [company, setCompany] = useState("");
  const [jd, setJd] = useState("");
  const [resumes, setResumes] = useState<{ name: string; text: string }[]>([]);
  const [paste, setPaste] = useState(false);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [per, setPer] = useState(8);
  const [busy, setBusy] = useState<"" | "files" | "gen">("");
  const [error, setError] = useState("");
  const [res, setRes] = useState<PlacementResponse | null>(null);

  const auto = drives.filter((d) => d.role.toLowerCase() === role.toLowerCase()).map((d) => d.id);
  const chosen = picked ?? (auto.length ? auto : drives.map((d) => d.id));

  async function addFiles(files: File[], to: "jd" | "resume") {
    setBusy("files"); setError("");
    try {
      const out = await Promise.all(files.map(readFile));
      if (to === "jd") setJd((j) => (j ? j + "\n\n" : "") + out.map((o) => o.text).join("\n\n"));
      else setResumes((r) => [...r, ...out]);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(""); }
  }

  async function generate() {
    setBusy("gen"); setError("");
    try {
      const r = await fetch("/api/placement/questions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ role, company, jd, resumes, perStudent: per, previous: drives.filter((d) => chosen.includes(d.id)).map(({ company, role, year, questions }) => ({ company, role, year, questions })) }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Failed");
      setRes(j);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(""); }
  }

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[400px_1fr]">
      <div className="card space-y-5 p-5 lg:sticky lg:top-6">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Role" className="col-span-2">
            <input className={inputCls} list="roles-gen" value={role} onChange={(e) => { setRole(e.target.value); setPicked(null); }} />
            <datalist id="roles-gen">{ROLES.map((r) => <option key={r} value={r} />)}</datalist>
          </Field>
          <Field label="Company"><input className={inputCls} value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Optional" /></Field>
          <Field label="Questions each"><input type="number" min={3} max={15} className={inputCls} value={per} onChange={(e) => setPer(Number(e.target.value) || 8)} /></Field>
        </div>
        <Field label="Job description">
          <textarea rows={5} className={inputCls} value={jd} onChange={(e) => setJd(e.target.value)} placeholder="Paste the JD, or upload it below" />
        </Field>
        <UploadButton label="Upload JD" onFiles={(f) => addFiles(f, "jd")} />

        <div>
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-ink-2">Student resumes</span>
            <span className="text-[12px] text-muted">{resumes.length ? `${resumes.length} added` : "none: a general set is made"}</span>
          </div>
          <ul className="mt-2 space-y-1.5">
            {resumes.map((r, i) => (
              <li key={i} className="flex items-center justify-between gap-2 rounded-lg bg-sunken px-3 py-1.5 text-[13px]">
                <span className="truncate text-ink">{r.name}</span>
                <span className="shrink-0 text-[11.5px] text-muted">{r.text.split(/\s+/).length} words</span>
                <button onClick={() => setResumes((l) => l.filter((_, j) => j !== i))} className="text-muted hover:text-orange" aria-label="Remove"><X className="size-3.5" /></button>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex flex-wrap gap-2">
            <UploadButton label="Upload resumes" multiple onFiles={(f) => addFiles(f, "resume")} />
            <Button size="sm" variant="ghost" onClick={() => setPaste((p) => !p)}>{paste ? "Cancel" : "Paste a resume"}</Button>
          </div>
          {paste && <PasteResume onAdd={(r) => { setResumes((l) => [...l, r]); setPaste(false); }} />}
        </div>

        <div>
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-ink-2">Base it on these drives</span>
            <button className="text-[12px] text-brand-ink underline" onClick={onDrives}>Manage</button>
          </div>
          <div className="mt-2 space-y-1">
            {drives.map((d) => (
              <label key={d.id} className="flex items-center gap-2 text-[13px] text-ink-2">
                <input type="checkbox" checked={chosen.includes(d.id)} onChange={() => setPicked(chosen.includes(d.id) ? chosen.filter((x) => x !== d.id) : [...chosen, d.id])} />
                {d.company} · {d.role} · {d.year}
              </label>
            ))}
            {!drives.length && <p className="text-[13px] text-muted">No drives yet. Add some under Previous drives.</p>}
          </div>
        </div>

        <Button className="w-full" onClick={generate} disabled={!!busy || !role.trim()}>
          {busy === "gen" ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
          {busy === "gen" ? "Preparing questions…" : busy === "files" ? "Reading files…" : `Prepare ${resumes.length > 1 ? `${resumes.length} students` : "questions"}`}
        </Button>
        {error && <p className="text-[13px] text-orange">{error}</p>}
      </div>

      <div className="min-w-0 space-y-4">
        {!res ? (
          <Empty title="Each student's practice set appears here">
            Questions are grouped by round (aptitude, coding, CS fundamentals, resume, JD and HR), with the reason each one was picked and the past question it is modelled on.
          </Empty>
        ) : (
          <>
            <p className="text-[12.5px] text-muted">{res.source === "claude" ? "Written by Claude from the JD, resumes and previous drives." : "Matched by keywords from the JD, resumes and previous drives."}</p>
            {res.warnings.map((w) => <p key={w} className="rounded-xl bg-orange/10 px-4 py-2 text-[13px] text-orange">{w}</p>)}
            {res.students.map((s, i) => <StudentCard key={i} plan={s} role={role} />)}
          </>
        )}
      </div>
    </div>
  );
}

function PasteResume({ onAdd }: { onAdd: (r: { name: string; text: string }) => void }) {
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  return (
    <div className="mt-2 space-y-2 rounded-xl border border-line p-3">
      <input className={inputCls} placeholder="Student name or roll number" value={name} onChange={(e) => setName(e.target.value)} />
      <textarea rows={5} className={inputCls} placeholder="Resume text" value={text} onChange={(e) => setText(e.target.value)} />
      <Button size="sm" disabled={!name.trim() || !text.trim()} onClick={() => onAdd({ name: name.trim(), text })}>Add resume</Button>
    </div>
  );
}

function StudentCard({ plan, role }: { plan: StudentPlan; role: string }) {
  const text = planText(role, plan);
  const groups = PCATS.map((c) => ({ c, qs: plan.questions.filter((q) => q.category === c) })).filter((g) => g.qs.length);
  return (
    <section className="card overflow-hidden">
      <header className="border-b border-line px-5 py-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-[19px] font-semibold tracking-[-0.01em] text-ink">{plan.student}</h3>
            <p className="mt-1 text-[13.5px] text-ink-2">{plan.focus}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="ghost" onClick={() => navigator.clipboard?.writeText(text)}><Copy className="size-4" /> Copy</Button>
            <SaveToWorkspace kind="placement" title={`${plan.student}: ${role}`} body={text} />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {plan.matched_skills.map((m) => <Chip key={m} tone="green">{m}</Chip>)}
          {plan.gaps.map((g) => <Chip key={g} tone="orange">Gap: {g}</Chip>)}
        </div>
      </header>
      <div className="divide-y divide-line">
        {groups.map((g) => (
          <div key={g.c} className="px-5 py-4">
            <p className="label">{g.c}</p>
            <ol className="mt-2 space-y-3">
              {g.qs.map((q, i) => (
                <li key={i}>
                  <p className="whitespace-pre-wrap text-[14.5px] leading-relaxed text-ink">{q.question}</p>
                  <p className="mt-1 text-[12.5px] text-muted">
                    <span className={clsx(q.difficulty === "Hard" ? "text-orange" : q.difficulty === "Medium" ? "text-brand-ink" : "")}>{q.difficulty}</span> · {q.why} · <span className="italic">{q.based_on}</span>
                  </p>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
    </section>
  );
}
