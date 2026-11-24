"use client";

import clsx from "clsx";
import { CheckCircle2, ClipboardPaste, Download, Loader2, Plus, Printer, Sparkles, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useApp } from "@/components/providers";
import { rollFromEmail, useClassrooms } from "@/lib/classrooms";
import { getCif } from "@/lib/knowledge";
import { blankAssessment, useAccreditation, type CourseObe } from "@/lib/accreditation";
import { uid } from "@/lib/user-data";
import { parseYmd } from "@/lib/academics";
import { ASSESSMENT_KINDS, OUTCOME_IDS, POS, PSOS, coAttainment, parseMarks, poAttainment, weakQuestions, type Assessment, type CoAttainment, type Level } from "@/lib/obe";
import { DEPARTMENTS, type CIF, type Classroom } from "@/lib/types";
import { Button, Chip, Empty, Field, Page, RoleOnly, Stat, Tabs, inputCls } from "@/components/ui";

// Accreditation workspace (faculty). Turns the CIF's course outcomes, the
// faculty member's CO-PO mapping and the marks they already have into the
// CO and PO attainment sheets that NBA and NAAC ask for.

type Tab = "mapping" | "marks" | "attainment" | "report";
const OUTCOME_NAME: Record<string, string> = Object.fromEntries([...POS, ...PSOS].map((p) => [p.id, p.name]));
const fmt = (v: number | null | undefined, d = 2) => (v === null || v === undefined ? "–" : v.toFixed(d));
const shortDate = (s: string) => parseYmd(s).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export function AccreditationPage() {
  return (
    <RoleOnly role="faculty">
      <Workspace />
    </RoleOnly>
  );
}

function Workspace() {
  const { email } = useApp();
  const { classrooms } = useClassrooms();
  const obe = useAccreditation();
  const rooms = classrooms.filter((c) => c.owner === email && c.courseCode && getCif(c.courseCode));
  const [roomId, setRoomId] = useState("");
  const [tab, setTab] = useState<Tab>("mapping");
  const room = rooms.find((r) => r.id === roomId) ?? rooms[0];
  const cif = room?.courseCode ? getCif(room.courseCode) : undefined;
  const course = room ? obe.courseFor(room.id, room.courseCode) : null;
  const assessments = room ? obe.assessmentsFor(room.id) : [];

  if (!obe.ready) return <Page title="Accreditation"><div className="h-40" /></Page>;
  if (!room || !cif || !course)
    return (
      <Page title="Accreditation" eyebrow="Teaching">
        <Empty title="No linked classrooms yet">Create a classroom and link it to a course. Its course outcomes come from the CIF, and the attainment report is built from your marks.</Empty>
      </Page>
    );

  return (
    <Page
      wide
      eyebrow="Teaching · NBA / NAAC"
      title="Accreditation"
      subtitle="Map course outcomes to programme outcomes, tag exam questions with outcomes, and get the attainment sheets for your course file. No spreadsheets."
      action={
        <select value={room.id} onChange={(e) => setRoomId(e.target.value)} className={clsx(inputCls, "w-auto min-w-[260px]")}>
          {rooms.map((r) => <option key={r.id} value={r.id}>{r.courseCode} · {r.name} · {r.section.split("·").pop()?.trim()}</option>)}
        </select>
      }
    >
      <Tabs value={tab} onChange={setTab} items={[
        { id: "mapping", label: "1. CO-PO mapping" },
        { id: "marks", label: "2. Assessments", count: assessments.length },
        { id: "attainment", label: "3. Attainment" },
        { id: "report", label: "4. Report" },
      ]} />
      <div className="mt-5">
        {tab === "mapping" && <MappingTab room={room} cif={cif} course={course} />}
        {tab === "marks" && <MarksTab room={room} cif={cif} assessments={assessments} />}
        {tab === "attainment" && <AttainmentTab room={room} cif={cif} course={course} assessments={assessments} />}
        {tab === "report" && <Report room={room} cif={cif} course={course} assessments={assessments} />}
      </div>
    </Page>
  );
}

// ---------------- 1. mapping ----------------

const cellTone = (v: number) =>
  v === 3 ? "bg-brand text-white" : v === 2 ? "bg-brand/55 text-white" : v === 1 ? "bg-brand-soft text-brand-ink" : "text-line-strong hover:bg-sunken";

function MappingTab({ room, cif, course }: { room: Classroom; cif: CIF; course: CourseObe }) {
  const { saveCourse } = useAccreditation();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const save = (fn: (c: CourseObe) => CourseObe) => saveCourse(room.id, room.courseCode, fn);

  const cycle = (co: string, po: string) =>
    save((c) => {
      const cur = c.mapping[co]?.[po] ?? 0;
      const next = ((cur + 1) % 4) as Level;
      const row = { ...c.mapping[co], [po]: next };
      if (!next) delete row[po];
      const notes = { ...c.notes, [co]: { ...c.notes[co] } };
      delete notes[co][po];
      return { ...c, mapping: { ...c.mapping, [co]: row }, notes, mappingSource: "edited", mappingReviewed: false };
    });

  const suggest = async () => {
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/accreditation/map", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ courseCode: cif.code }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      save((c) => ({ ...c, mapping: j.mapping, notes: j.notes, mappingSource: j.source === "claude" ? "claude" : "suggested", mappingReviewed: false }));
      setMsg(j.warnings?.[0] ?? "New mapping suggested from the full syllabus. Hover a cell to see why.");
    } catch (e) {
      setMsg(`Could not suggest a mapping: ${(e as Error).message}`);
    } finally { setBusy(false); }
  };

  const avg = OUTCOME_IDS.map((po) => {
    const vals: number[] = cif.outcomes.map((o) => course.mapping[o.id]?.[po] ?? 0).filter(Boolean);
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  });

  return (
    <div className="space-y-4">
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <div>
            <h2 className="text-[15px] font-semibold text-ink">{cif.code} {cif.title}</h2>
            <p className="mt-0.5 text-[12.5px] text-muted">
              {course.mappingSource === "claude" ? "Suggested by Claude from the syllabus." : course.mappingSource === "edited" ? "Edited by you." : "Suggested from each outcome's wording and Bloom level."} Click a cell to change it: blank, 1 slight, 2 moderate, 3 substantial.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={suggest} disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} Suggest again</Button>
            {course.mappingReviewed
              ? <Chip tone="green"><CheckCircle2 className="size-3.5" /> Reviewed</Chip>
              : <Button size="sm" onClick={() => save((c) => ({ ...c, mappingReviewed: true }))}>Mark as reviewed</Button>}
          </div>
        </div>
        {msg && <p className="border-b border-line bg-sunken px-5 py-2 text-[12.5px] text-ink-2">{msg}</p>}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-line text-[11.5px] text-muted">
                <th className="w-[34%] px-5 py-2 text-left font-medium">Course outcome</th>
                {OUTCOME_IDS.map((po) => <th key={po} title={OUTCOME_NAME[po]} className="px-1 py-2 text-center font-mono font-medium">{po.replace("PSO", "S").replace("PO", "")}</th>)}
              </tr>
            </thead>
            <tbody>
              {cif.outcomes.map((o) => (
                <tr key={o.id} className="border-b border-line">
                  <td className="px-5 py-2.5 align-top">
                    <span className="font-mono text-[12px] font-semibold text-brand-ink">{o.id}</span>
                    <span className="ml-2 text-ink-2">{o.text}</span>
                    <span className="ml-1.5 text-[11.5px] text-muted">({o.bloom})</span>
                  </td>
                  {OUTCOME_IDS.map((po) => {
                    const v = course.mapping[o.id]?.[po] ?? 0;
                    const why = course.notes[o.id]?.[po];
                    return (
                      <td key={po} className="px-0.5 py-1 text-center">
                        <button onClick={() => cycle(o.id, po)} title={`${o.id} → ${po} ${OUTCOME_NAME[po]}${why ? `: ${why}` : ""}`}
                          className={clsx("size-8 rounded-lg font-mono text-[13px] font-semibold transition-colors", cellTone(v))}>
                          {v || "·"}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr className="bg-sunken/60 text-[12px]">
                <td className="px-5 py-2 font-medium text-ink-2">Course average</td>
                {avg.map((a, i) => <td key={i} className="py-2 text-center font-mono text-ink-2">{a === null ? "" : a.toFixed(1)}</td>)}
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      <details className="card px-5 py-3 text-[13px] text-ink-2">
        <summary className="cursor-pointer font-medium text-ink">What the programme outcomes mean</summary>
        <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {[...POS, ...PSOS].map((p) => (
            <div key={p.id}><dt className="font-medium text-ink"><span className="font-mono text-brand-ink">{p.id}</span> {p.name}</dt><dd className="text-[12.5px] text-muted">{p.text}</dd></div>
          ))}
        </dl>
      </details>
    </div>
  );
}

// ---------------- 2. assessments and marks ----------------

function MarksTab({ room, cif, assessments }: { room: Classroom; cif: CIF; assessments: Assessment[] }) {
  const { saveAssessment, removeAssessment } = useAccreditation();
  const [editing, setEditing] = useState<Assessment | null>(null);
  const students = room.members.map((m) => m.email);

  if (editing)
    return <AssessmentEditor key={editing.id} initial={editing} cif={cif} students={students}
      onCancel={() => setEditing(null)}
      onSave={(a) => { saveAssessment(a); setEditing(null); }}
      onDelete={assessments.some((a) => a.id === editing.id) ? () => { removeAssessment(editing.id); setEditing(null); } : undefined} />;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13.5px] text-ink-2">Each question is tagged with the course outcome it tests. Enter marks by hand or paste them from Excel.</p>
        <Button onClick={() => setEditing(blankAssessment(room.id, cif.outcomes.map((o) => o.id)))}><Plus className="size-4" /> Add assessment</Button>
      </div>
      {!assessments.length && <Empty title="No assessments yet">Add your first quiz, assignment or exam. Attainment is calculated from these.</Empty>}
      <div className="grid gap-3 md:grid-cols-2">
        {assessments.map((a) => {
          const max = a.questions.reduce((s, q) => s + q.max, 0);
          const entered = students.filter((e) => a.marks[e] && Object.keys(a.marks[e]).length).length;
          const totals = students.map((e) => a.questions.reduce((s, q) => s + (a.marks[e]?.[q.id] ?? 0), 0)).filter((_, i) => a.marks[students[i]]);
          const avg = totals.length ? (totals.reduce((x, y) => x + y, 0) / totals.length / (max || 1)) * 100 : 0;
          return (
            <button key={a.id} onClick={() => setEditing(a)} className="card p-5 text-left transition-shadow hover:ring-2 hover:ring-brand/30">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[15px] font-semibold text-ink">{a.name}</p>
                  <p className="mt-0.5 text-[12.5px] text-muted">{a.kind} · {shortDate(a.date)} · {max} marks</p>
                </div>
                <Chip tone={entered === students.length ? "green" : "orange"}>{entered}/{students.length} entered</Chip>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {a.questions.map((q) => <span key={q.id} className="rounded-md bg-sunken px-2 py-0.5 font-mono text-[11.5px] text-ink-2">{q.label} · {q.max} · <span className="text-brand-ink">{q.co}</span></span>)}
              </div>
              {entered > 0 && <p className="mt-3 text-[12.5px] text-muted">Class average {avg.toFixed(0)}%</p>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function AssessmentEditor({ initial, cif, students, onSave, onCancel, onDelete }: {
  initial: Assessment; cif: CIF; students: string[]; onSave: (a: Assessment) => void; onCancel: () => void; onDelete?: () => void;
}) {
  const [a, setA] = useState<Assessment>(initial);
  const [paste, setPaste] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const cos = cif.outcomes.map((o) => o.id);
  const setQ = (id: string, patch: Partial<Assessment["questions"][number]>) => setA((x) => ({ ...x, questions: x.questions.map((q) => (q.id === id ? { ...q, ...patch } : q)) }));
  const setMark = (email: string, qid: string, raw: string) =>
    setA((x) => {
      const row = { ...x.marks[email] };
      const q = x.questions.find((qq) => qq.id === qid)!;
      if (raw === "") delete row[qid];
      else row[qid] = Math.max(0, Math.min(q.max, Number(raw)));
      return { ...x, marks: { ...x.marks, [email]: row } };
    });

  const applyPaste = () => {
    if (!paste) return;
    const { rows, bad } = parseMarks(paste, a.questions);
    const known = Object.keys(rows).filter((e) => students.includes(e));
    const unknown = Object.keys(rows).filter((e) => !students.includes(e));
    setA((x) => ({ ...x, marks: { ...x.marks, ...Object.fromEntries(known.map((e) => [e, rows[e]])) } }));
    setNote(`Filled marks for ${known.length} student${known.length === 1 ? "" : "s"}.${unknown.length ? ` Not in this classroom: ${unknown.map(rollFromEmail).join(", ")}.` : ""}${bad.length ? ` Rows without numbers: ${bad.join(", ")}.` : ""}`);
    setPaste(null);
  };

  return (
    <div className="space-y-4">
      <section className="card p-5">
        <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
          <Field label="Name"><input className={inputCls} value={a.name} placeholder="e.g. Quiz 2" onChange={(e) => setA({ ...a, name: e.target.value })} /></Field>
          <Field label="Type">
            <select className={inputCls} value={a.kind} onChange={(e) => setA({ ...a, kind: e.target.value as Assessment["kind"] })}>
              {ASSESSMENT_KINDS.map((k) => <option key={k}>{k}</option>)}
            </select>
          </Field>
          <Field label="Date"><input type="date" className={inputCls} value={a.date} onChange={(e) => setA({ ...a, date: e.target.value })} /></Field>
        </div>
        <p className="mt-5 text-[13px] font-medium text-ink-2">Questions</p>
        <div className="mt-2 space-y-2">
          {a.questions.map((q) => (
            <div key={q.id} className="grid grid-cols-[1fr_90px_1.6fr_36px] items-center gap-2">
              <input className={inputCls} value={q.label} onChange={(e) => setQ(q.id, { label: e.target.value })} aria-label="Question label" />
              <input type="number" min={0.5} step={0.5} className={inputCls} value={q.max} onChange={(e) => setQ(q.id, { max: Number(e.target.value) || 1 })} aria-label="Maximum marks" />
              <select className={inputCls} value={q.co} onChange={(e) => setQ(q.id, { co: e.target.value })} aria-label="Course outcome">
                {cif.outcomes.map((o) => <option key={o.id} value={o.id}>{o.id}: {o.text.slice(0, 60)}{o.text.length > 60 ? "…" : ""}</option>)}
              </select>
              <Button size="sm" variant="danger" onClick={() => setA({ ...a, questions: a.questions.filter((x) => x.id !== q.id) })} aria-label="Remove question"><X className="size-4" /></Button>
            </div>
          ))}
          <Button size="sm" variant="secondary" onClick={() => setA({ ...a, questions: [...a.questions, { id: uid(), label: `Q${a.questions.length + 1}`, max: 5, co: cos[a.questions.length % cos.length] }] })}><Plus className="size-4" /> Question</Button>
        </div>
      </section>

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
          <h3 className="text-[15px] font-semibold text-ink">Marks</h3>
          <Button size="sm" variant="secondary" onClick={() => setPaste(paste === null ? "" : null)}><ClipboardPaste className="size-4" /> Paste from Excel</Button>
        </div>
        {paste !== null && (
          <div className="border-b border-line bg-sunken/60 px-5 py-4">
            <p className="text-[12.5px] text-ink-2">One row per student: roll number, then marks in the order {a.questions.map((q) => q.label).join(", ")}. Copy the cells straight from Excel.</p>
            <textarea autoFocus rows={5} className={clsx(inputCls, "mt-2 font-mono text-[12.5px]")} placeholder={"23ucs045\t4\t3.5\t7\n23ucs012\t5\t4\t6"} value={paste} onChange={(e) => setPaste(e.target.value)} />
            <Button size="sm" className="mt-2" onClick={applyPaste} disabled={!paste.trim()}>Fill marks</Button>
          </div>
        )}
        {note && <p className="border-b border-line px-5 py-2 text-[12.5px] text-ink-2">{note}</p>}
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead className="text-[11.5px] text-muted">
              <tr className="border-b border-line">
                <th className="px-5 py-2 text-left font-medium">Student</th>
                {a.questions.map((q) => <th key={q.id} className="px-2 py-2 text-center font-medium">{q.label}<span className="block font-mono text-[10.5px] text-brand-ink">{q.co} · /{q.max}</span></th>)}
                <th className="px-5 py-2 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {students.map((e) => (
                <tr key={e} className="border-b border-line last:border-0">
                  <td className="px-5 py-1.5 font-mono text-[12.5px] uppercase text-ink">{rollFromEmail(e)}</td>
                  {a.questions.map((q) => (
                    <td key={q.id} className="px-1 py-1 text-center">
                      <input inputMode="decimal" value={a.marks[e]?.[q.id] ?? ""} onChange={(ev) => setMark(e, q.id, ev.target.value.replace(/[^0-9.]/g, ""))}
                        className="h-8 w-16 rounded-lg border border-line bg-surface text-center font-mono text-[13px] text-ink outline-none focus:border-brand" aria-label={`${rollFromEmail(e)} ${q.label}`} />
                    </td>
                  ))}
                  <td className="px-5 py-1.5 text-right font-mono tabular-nums text-ink-2">{a.questions.reduce((s, q) => s + (a.marks[e]?.[q.id] ?? 0), 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => onSave({ ...a, name: a.name.trim() || `${a.kind} ${shortDate(a.date)}` })} disabled={!a.questions.length}>Save assessment</Button>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        {onDelete && <Button variant="danger" className="ml-auto" onClick={onDelete}><Trash2 className="size-4" /> Delete</Button>}
      </div>
    </div>
  );
}

// ---------------- 3. attainment ----------------

function useAttainment(room: Classroom, cif: CIF, course: CourseObe, assessments: Assessment[]) {
  return useMemo(() => {
    const students = room.members.map((m) => m.email);
    const cos = coAttainment(cif, assessments, course.survey, students, course.settings);
    const pos = poAttainment(course.mapping, cos);
    const weak = weakQuestions(assessments, students).slice(0, 5);
    return { students, cos, pos, weak };
  }, [room, cif, course, assessments]);
}

function LevelBars({ cos, target }: { cos: CoAttainment[]; target: number }) {
  const W = 520, H = 180, L = 28, B = 24, bw = (W - L) / Math.max(cos.length, 1);
  const y = (v: number) => H - B - (v / 3) * (H - B - 10);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="CO attainment against target">
      {[0, 1, 2, 3].map((v) => (
        <g key={v}>
          <line x1={L} x2={W} y1={y(v)} y2={y(v)} className="stroke-[var(--color-line)]" />
          <text x={L - 8} y={y(v) + 4} textAnchor="end" className="fill-[var(--color-muted)] text-[10px]">{v}</text>
        </g>
      ))}
      {cos.map((c, i) => !c.students ? (
        <g key={c.co.id}>
          <title>{`${c.co.id}: not assessed yet`}</title>
          <rect x={L + i * bw + bw * 0.22} y={y(3)} width={bw * 0.56} height={y(0) - y(3)} rx={4} strokeDasharray="4 4" className="fill-none stroke-[var(--color-line-strong)]" />
          <text x={L + i * bw + bw / 2} y={H - 7} textAnchor="middle" className="fill-[var(--color-ink-2)] font-mono text-[11px]">{c.co.id}</text>
          <text x={L + i * bw + bw / 2} y={y(1.5)} textAnchor="middle" className="fill-[var(--color-muted)] text-[10px]">not yet</text>
        </g>
      ) : (
        <g key={c.co.id}>
          <title>{`${c.co.id}: ${c.final.toFixed(2)} (target ${target})`}</title>
          <rect x={L + i * bw + bw * 0.22} y={y(c.final)} width={bw * 0.56} height={Math.max(y(0) - y(c.final), 1)} rx={4}
            className={c.met ? "fill-[var(--color-brand)]" : "fill-[var(--color-orange)]"} />
          <text x={L + i * bw + bw / 2} y={H - 7} textAnchor="middle" className="fill-[var(--color-ink-2)] font-mono text-[11px]">{c.co.id}</text>
          <text x={L + i * bw + bw / 2} y={y(c.final) - 5} textAnchor="middle" className="fill-[var(--color-ink)] font-mono text-[10.5px]">{c.final.toFixed(2)}</text>
        </g>
      ))}
      <line x1={L} x2={W} y1={y(target)} y2={y(target)} strokeDasharray="5 4" className="stroke-[var(--color-ink-2)]" />
      <text x={W - 2} y={y(target) - 5} textAnchor="end" className="fill-[var(--color-ink-2)] text-[10px]">target {target}</text>
    </svg>
  );
}

function AttainmentTab({ room, cif, course, assessments }: { room: Classroom; cif: CIF; course: CourseObe; assessments: Assessment[] }) {
  const { saveCourse } = useAccreditation();
  const { students, cos, pos, weak } = useAttainment(room, cif, course, assessments);
  const s = course.settings;
  const set = (patch: Partial<typeof s>) => saveCourse(room.id, room.courseCode, (c) => ({ ...c, settings: { ...c.settings, ...patch } }));
  const met = cos.filter((c) => c.met).length;
  const assessed = cos.filter((c) => c.students);
  const surveyN = Object.keys(course.survey).length;
  const mapped = pos.filter((p) => p.value !== null);

  if (!assessments.length) return <Empty title="Add an assessment first">Attainment is calculated from marks on questions tagged with course outcomes.</Empty>;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="Outcomes at target" value={`${met}/${cos.length}`} hint={`target level ${s.targetLevel} of 3`} />
        <Stat label="Average CO attainment" value={fmt(assessed.reduce((a, c) => a + c.final, 0) / (assessed.length || 1))} hint={assessed.length < cos.length ? `out of 3 · ${cos.length - assessed.length} not assessed yet` : "out of 3"} />
        <Stat label="Average PO attainment" value={fmt(mapped.reduce((a, p) => a + (p.value ?? 0), 0) / (mapped.length || 1))} hint={`${mapped.length} outcomes mapped`} />
        <Stat label="Exit survey" value={`${surveyN}/${students.length}`} hint="students responded" />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
        <section className="card p-5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[15px] font-semibold text-ink">CO attainment</h2>
            <span className="text-[12px] text-muted">orange = below target</span>
          </div>
          <div className="mt-3"><LevelBars cos={cos} target={s.targetLevel} /></div>
        </section>
        <section className="card p-5">
          <h2 className="text-[15px] font-semibold text-ink">Where the class lost marks</h2>
          <p className="mt-1 text-[12.5px] text-muted">Lowest-scoring questions. Start the action plan here.</p>
          <ul className="mt-3 space-y-2.5">
            {weak.map((w) => (
              <li key={w.a.id + w.q.id} className="text-[13.5px]">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-ink">{w.a.name} · {w.q.label} <span className="font-mono text-[12px] text-brand-ink">{w.q.co}</span></span>
                  <span className={clsx("font-mono text-[12.5px]", w.avg < s.studentTarget ? "text-orange" : "text-ink-2")}>{w.avg.toFixed(0)}%</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-sunken"><div className={clsx("h-full rounded-full", w.avg < s.studentTarget ? "bg-orange" : "bg-brand")} style={{ width: `${w.avg}%` }} /></div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-[13px]">
            <thead className="text-[11.5px] text-muted">
              <tr className="border-b border-line">
                <th className="px-5 py-2 text-left font-medium">Outcome</th>
                <th className="px-3 py-2 text-right font-medium">Questions</th>
                <th className="px-3 py-2 text-right font-medium">Students ≥ {s.studentTarget}%</th>
                <th className="px-3 py-2 text-right font-medium">Direct</th>
                <th className="px-3 py-2 text-right font-medium">Survey</th>
                <th className="px-3 py-2 text-right font-medium">Final</th>
                <th className="px-5 py-2 text-left font-medium">Action if below target</th>
              </tr>
            </thead>
            <tbody>
              {cos.map((c) => (
                <tr key={c.co.id} className="border-b border-line align-top last:border-0">
                  <td className="px-5 py-2.5"><span className="font-mono font-semibold text-brand-ink">{c.co.id}</span> <span className="text-ink-2">{c.co.text.slice(0, 70)}{c.co.text.length > 70 ? "…" : ""}</span></td>
                  <td className="px-3 py-2.5 text-right font-mono text-ink-2">{c.questions}</td>
                  <td className="px-3 py-2.5 text-right font-mono text-ink-2">{c.students ? `${c.attained}/${c.students} · ${c.pctAttained.toFixed(0)}%` : "–"}</td>
                  <td className="px-3 py-2.5 text-right font-mono text-ink">{c.students ? c.direct : "–"}</td>
                  <td className="px-3 py-2.5 text-right font-mono text-ink-2">{fmt(c.indirect)}</td>
                  <td className="px-3 py-2.5 text-right"><Chip tone={!c.students ? "neutral" : c.met ? "green" : "orange"}>{c.students ? c.final.toFixed(2) : "No marks"}</Chip></td>
                  <td className="px-5 py-2">
                    {c.students > 0 && !c.met ? (
                      <input className={clsx(inputCls, "py-1.5 text-[13px]")} placeholder="e.g. Extra tutorial on design patterns before end-sem"
                        value={course.actions[c.co.id] ?? ""} onChange={(e) => saveCourse(room.id, room.courseCode, (x) => ({ ...x, actions: { ...x.actions, [c.co.id]: e.target.value } }))} />
                    ) : <span className="text-[12.5px] text-muted">{c.students ? "Met" : ""}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="text-[15px] font-semibold text-ink">PO and PSO attainment from this course</h2>
        <div className="mt-4 grid grid-cols-7 gap-2 sm:grid-cols-14">
          {pos.map((p) => (
            <div key={p.po} title={OUTCOME_NAME[p.po]} className="text-center">
              <div className="relative mx-auto h-20 w-full max-w-[40px] overflow-hidden rounded-lg bg-sunken">
                {p.value !== null && <div className="absolute inset-x-0 bottom-0 rounded-lg bg-brand" style={{ height: `${(p.value / 3) * 100}%` }} />}
              </div>
              <p className="mt-1 font-mono text-[11px] text-ink-2">{p.po.replace("PSO", "S").replace("PO", "")}</p>
              <p className="font-mono text-[11px] text-ink">{p.value === null ? "–" : p.value.toFixed(1)}</p>
            </div>
          ))}
        </div>
      </section>

      <details className="card px-5 py-4">
        <summary className="cursor-pointer text-[14px] font-medium text-ink">Calculation settings</summary>
        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          <Field label="Student attains a CO at" hint="% of that CO's marks"><input type="number" className={inputCls} value={s.studentTarget} onChange={(e) => set({ studentTarget: Number(e.target.value) || 0 })} /></Field>
          <Field label="Level 1 / 2 / 3 at" hint="% of students attaining">
            <div className="flex gap-1.5">
              {s.levels.map((v, i) => <input key={i} type="number" className={inputCls} value={v} onChange={(e) => { const l = [...s.levels] as typeof s.levels; l[i] = Number(e.target.value) || 0; set({ levels: l }); }} />)}
            </div>
          </Field>
          <Field label="Weight of marks" hint="the rest comes from the exit survey"><input type="number" className={inputCls} value={s.directWeight} onChange={(e) => set({ directWeight: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })} /></Field>
          <Field label="Target level" hint="out of 3"><input type="number" step={0.1} className={inputCls} value={s.targetLevel} onChange={(e) => set({ targetLevel: Number(e.target.value) || 0 })} /></Field>
        </div>
      </details>
    </div>
  );
}

// ---------------- 4. report ----------------

function csv(rows: (string | number)[][]) {
  return rows.map((r) => r.map((c) => (/[",\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c)).join(",")).join("\n");
}

function Report({ room, cif, course, assessments }: { room: Classroom; cif: CIF; course: CourseObe; assessments: Assessment[] }) {
  const { email } = useApp();
  const { students, cos, pos } = useAttainment(room, cif, course, assessments);
  const s = course.settings;

  const download = () => {
    const rows: (string | number)[][] = [["Course", `${cif.code} ${cif.title}`], ["Section", room.section], [], ["CO", "Outcome", "Students attained", "Students with marks", "Direct", "Survey", "Final", "Met target"]];
    cos.forEach((c) => rows.push([c.co.id, c.co.text, c.attained, c.students, c.direct, c.indirect === null ? "" : c.indirect.toFixed(2), c.final.toFixed(2), c.met ? "Yes" : "No"]));
    rows.push([], ["CO-PO mapping", ...OUTCOME_IDS]);
    cif.outcomes.forEach((o) => rows.push([o.id, ...OUTCOME_IDS.map((p) => course.mapping[o.id]?.[p] ?? "")]));
    rows.push([], ["PO attainment", ...pos.map((p) => p.po)], ["", ...pos.map((p) => (p.value === null ? "" : p.value.toFixed(2)))]);
    const url = URL.createObjectURL(new Blob([csv(rows)], { type: "text/csv" }));
    const link = Object.assign(document.createElement("a"), { href: url, download: `${cif.code}-attainment.csv` });
    link.click();
    URL.revokeObjectURL(url);
  };

  const th = "border border-line px-2 py-1.5 text-left font-medium";
  const td = "border border-line px-2 py-1.5";
  return (
    <div>
      <div className="no-print mb-4 flex flex-wrap gap-2">
        <Button onClick={() => window.print()}><Printer className="size-4" /> Print or save as PDF</Button>
        <Button variant="secondary" onClick={download}><Download className="size-4" /> Download CSV</Button>
        {!course.mappingReviewed && <p className="self-center text-[12.5px] text-orange">The CO-PO mapping has not been marked as reviewed yet.</p>}
      </div>
      <article className="card mx-auto max-w-[900px] space-y-6 px-8 py-8 text-[13px] text-ink print:border-0 print:shadow-none">
        <header className="border-b border-line pb-4">
          <p className="label">The LNM Institute of Information Technology, Jaipur</p>
          <h2 className="mt-2 font-display text-[24px] font-semibold tracking-[-0.02em]">Course outcome attainment report</h2>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-[13px] sm:grid-cols-3">
            <div><dt className="text-muted">Course</dt><dd className="font-medium">{cif.code} {cif.title}</dd></div>
            <div><dt className="text-muted">Department</dt><dd>{DEPARTMENTS[cif.department]}</dd></div>
            <div><dt className="text-muted">Class</dt><dd>{room.section}</dd></div>
            <div><dt className="text-muted">Semester / year</dt><dd>{cif.semester || "–"} · {cif.academicYear || "–"}</dd></div>
            <div><dt className="text-muted">Students</dt><dd>{students.length}</dd></div>
            <div><dt className="text-muted">Prepared by</dt><dd>{email}</dd></div>
          </dl>
        </header>

        <section>
          <h3 className="text-[15px] font-semibold">1. Course outcomes</h3>
          <ol className="mt-2 space-y-1">{cif.outcomes.map((o) => <li key={o.id}><span className="font-mono font-semibold text-brand-ink">{o.id}</span> {o.text} <span className="text-muted">({o.bloom})</span></li>)}</ol>
        </section>

        <section>
          <h3 className="text-[15px] font-semibold">2. CO-PO / PSO mapping</h3>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full border-collapse text-center font-mono text-[12px]">
              <thead><tr><th className={th}>CO</th>{OUTCOME_IDS.map((p) => <th key={p} className={clsx(th, "text-center")}>{p}</th>)}</tr></thead>
              <tbody>{cif.outcomes.map((o) => <tr key={o.id}><td className={clsx(td, "text-left")}>{o.id}</td>{OUTCOME_IDS.map((p) => <td key={p} className={td}>{course.mapping[o.id]?.[p] || "-"}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <p className="mt-1 text-[12px] text-muted">3 substantial, 2 moderate, 1 slight, - not mapped.</p>
        </section>

        <section>
          <h3 className="text-[15px] font-semibold">3. Assessment plan</h3>
          <table className="mt-2 w-full border-collapse text-[12.5px]">
            <thead><tr><th className={th}>Assessment</th><th className={th}>Date</th><th className={th}>Questions → outcomes</th><th className={clsx(th, "text-right")}>Marks</th></tr></thead>
            <tbody>{assessments.map((a) => (
              <tr key={a.id}><td className={td}>{a.name} ({a.kind})</td><td className={td}>{shortDate(a.date)}</td><td className={clsx(td, "font-mono")}>{a.questions.map((q) => `${q.label}→${q.co}`).join(", ")}</td><td className={clsx(td, "text-right font-mono")}>{a.questions.reduce((x, q) => x + q.max, 0)}</td></tr>
            ))}</tbody>
          </table>
        </section>

        <section>
          <h3 className="text-[15px] font-semibold">4. CO attainment</h3>
          <p className="mt-1 text-ink-2">A student attains a CO when they score at least {s.studentTarget}% on its questions. Level 3 when {s.levels[2]}% or more of students attain it, level 2 at {s.levels[1]}%, level 1 at {s.levels[0]}%. Final attainment is {s.directWeight}% direct (marks) and {100 - s.directWeight}% indirect (course exit survey, rated 1 to 5 and scaled to 3). Target level: {s.targetLevel}.</p>
          <table className="mt-2 w-full border-collapse text-[12.5px]">
            <thead><tr><th className={th}>CO</th><th className={clsx(th, "text-right")}>Attained</th><th className={clsx(th, "text-right")}>Direct</th><th className={clsx(th, "text-right")}>Indirect</th><th className={clsx(th, "text-right")}>Final</th><th className={th}>Status</th></tr></thead>
            <tbody>{cos.map((c) => (
              <tr key={c.co.id}><td className={clsx(td, "font-mono")}>{c.co.id}</td><td className={clsx(td, "text-right font-mono")}>{c.attained}/{c.students} ({c.pctAttained.toFixed(0)}%)</td><td className={clsx(td, "text-right font-mono")}>{c.direct}</td><td className={clsx(td, "text-right font-mono")}>{fmt(c.indirect)}</td><td className={clsx(td, "text-right font-mono font-semibold")}>{c.final.toFixed(2)}</td><td className={td}>{!c.students ? "Not assessed yet" : c.met ? "Met" : "Below target"}</td></tr>
            ))}</tbody>
          </table>
        </section>

        <section>
          <h3 className="text-[15px] font-semibold">5. PO / PSO attainment from this course</h3>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full border-collapse text-center font-mono text-[12px]">
              <thead><tr>{pos.map((p) => <th key={p.po} className={clsx(th, "text-center")}>{p.po}</th>)}</tr></thead>
              <tbody><tr>{pos.map((p) => <td key={p.po} className={td}>{p.value === null ? "-" : p.value.toFixed(2)}</td>)}</tr></tbody>
            </table>
          </div>
        </section>

        <section>
          <h3 className="text-[15px] font-semibold">6. Gaps and action plan</h3>
          {cos.filter((c) => c.students && !c.met).length ? (
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {cos.filter((c) => c.students && !c.met).map((c) => <li key={c.co.id}><span className="font-mono">{c.co.id}</span> reached {c.final.toFixed(2)} against a target of {s.targetLevel}. Action: {course.actions[c.co.id]?.trim() || <span className="text-orange">to be added on the Attainment tab</span>}</li>)}
            </ul>
          ) : <p className="mt-2 text-ink-2">All course outcomes met the target.</p>}
        </section>

        <footer className="grid grid-cols-2 gap-10 pt-10 text-[12.5px] text-muted">
          <p className="border-t border-line-strong pt-2">Course coordinator</p>
          <p className="border-t border-line-strong pt-2">Head of department</p>
        </footer>
      </article>
    </div>
  );
}
