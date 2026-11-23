"use client";

import clsx from "clsx";
import { Copy, Loader2, Pencil, Plus, Printer, Send, Sparkles, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useApp } from "@/components/providers";
import { useClassrooms } from "@/lib/classrooms";
import { allCourses, getCif } from "@/lib/knowledge";
import { uid, useUserState } from "@/lib/user-data";
import { BLOOMS, QTYPES, type BloomLevel, type Difficulty, type GeneratedQuestion, type QType, type QuestionResponse, type TeachingSkill } from "@/lib/generators";
import { Button, Chip, Empty, Field, Page, RoleOnly, Tabs, inputCls } from "@/components/ui";
import { SaveToWorkspace } from "@/components/workspaces";

// Teaching studio (faculty only). A faculty member describes how they write
// and teach once, as a "teaching skill", and then generates questions from
// any course's syllabus in that style.

const STARTER: Omit<TeachingSkill, "id" | "createdAt">[] = [
  {
    name: "Concept first, real examples",
    writing: "Short, direct sentences. Start with a scenario from a real system (a campus app, a bank, a railway booking site) and then ask the question. Avoid 'Define X' unless it is a viva. State marks in brackets at the end.",
    teaching: "I explain the idea with a picture or analogy first, then the formal definition, then a worked example on the board. I like students to compare two approaches and say when each is better.",
    samples: "1. The LNMIIT mess app crashes during lunch rush. Which software quality attributes are failing, and how would you test for them? [5]\n2. Draw the use-case diagram for issuing a library book. Mark one include and one extend relationship. [4]",
  },
];

export function TeachingStudio() {
  return (
    <RoleOnly role="faculty">
      <Studio />
    </RoleOnly>
  );
}

function Studio() {
  const [tab, setTab] = useState<"generate" | "skills">("generate");
  const [skills, setSkills, ready] = useUserState<TeachingSkill[]>("teaching-skills", () => STARTER.map((s) => ({ ...s, id: uid(), createdAt: Date.now() })));
  return (
    <Page
      wide
      eyebrow="Teaching"
      title="Teaching studio"
      subtitle="Describe how you write and teach once. Then generate questions from any syllabus in your own style, for quizzes, tutorials, assignments or viva."
      action={<Tabs value={tab} onChange={setTab} items={[{ id: "generate", label: "Generate questions" }, { id: "skills", label: "My teaching skills", count: skills.length }]} />}
    >
      {!ready ? <div className="h-40" /> : tab === "generate" ? <Generator skills={skills} onSkills={() => setTab("skills")} /> : <Skills skills={skills} setSkills={setSkills} />}
    </Page>
  );
}

// ---------------- skills ----------------
function Skills({ skills, setSkills }: { skills: TeachingSkill[]; setSkills: (fn: (s: TeachingSkill[]) => TeachingSkill[]) => void }) {
  const [editing, setEditing] = useState<TeachingSkill | null>(null);
  const blank = (): TeachingSkill => ({ id: uid(), name: "", writing: "", teaching: "", samples: "", createdAt: Date.now() });
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1.1fr]">
      <div className="space-y-3">
        {skills.map((s) => (
          <div key={s.id} className={clsx("card p-5", editing?.id === s.id && "ring-2 ring-brand/40")}>
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-[15px] font-semibold text-ink">{s.name}</h3>
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => setEditing(s)} aria-label="Edit"><Pencil className="size-4" /></Button>
                <Button size="sm" variant="danger" onClick={() => setSkills((l) => l.filter((x) => x.id !== s.id))} aria-label="Delete"><Trash2 className="size-4" /></Button>
              </div>
            </div>
            <p className="mt-2 line-clamp-3 text-[13.5px] leading-relaxed text-ink-2">{s.writing}</p>
            {s.samples && <p className="mt-2 text-[12px] text-muted">{s.samples.split("\n").filter(Boolean).length} sample questions</p>}
          </div>
        ))}
        <Button variant="secondary" onClick={() => setEditing(blank())}><Plus className="size-4" /> New teaching skill</Button>
      </div>
      {editing ? (
        <form
          className="card space-y-4 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!editing.name.trim()) return;
            setSkills((l) => (l.some((x) => x.id === editing.id) ? l.map((x) => (x.id === editing.id ? editing : x)) : [editing, ...l]));
            setEditing(null);
          }}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-[15px] font-semibold text-ink">{skills.some((x) => x.id === editing.id) ? "Edit skill" : "New teaching skill"}</h3>
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(null)} aria-label="Close"><X className="size-4" /></Button>
          </div>
          <Field label="Name"><input className={inputCls} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="e.g. Exam style, Viva style, Lab-first" /></Field>
          <Field label="How you write questions" hint="Tone, length, format, how you show marks, what you avoid.">
            <textarea rows={4} className={inputCls} value={editing.writing} onChange={(e) => setEditing({ ...editing, writing: e.target.value })} />
          </Field>
          <Field label="How you teach" hint="Analogies, real-world examples, step-by-step derivations, case studies…">
            <textarea rows={4} className={inputCls} value={editing.teaching} onChange={(e) => setEditing({ ...editing, teaching: e.target.value })} />
          </Field>
          <Field label="Sample questions you have written" hint="Optional. Paste a few; new questions will match their voice without copying them.">
            <textarea rows={5} className={clsx(inputCls, "font-mono text-[13px]")} value={editing.samples} onChange={(e) => setEditing({ ...editing, samples: e.target.value })} />
          </Field>
          <Button type="submit" disabled={!editing.name.trim()}>Save skill</Button>
        </form>
      ) : (
        <div className="panel flex items-center justify-center p-8 text-center text-[14px] text-ink-2">
          A teaching skill tells the generator how you write and how you teach. Make one per style, for example one for end-sem papers and one for viva.
        </div>
      )}
    </div>
  );
}

// ---------------- generator ----------------
function toggle<T>(list: T[], v: T) {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

export function questionsText(course: string, qs: GeneratedQuestion[], answers: boolean) {
  return [
    course,
    "",
    ...qs.map((q, i) =>
      [
        `${i + 1}. ${q.question}${q.marks ? ` [${q.marks}]` : ""}`,
        ...q.options.map((o, j) => `   ${String.fromCharCode(97 + j)}) ${o}`),
        `   (${q.type} · ${q.bloom} · ${q.difficulty}${q.outcome ? ` · ${q.outcome}` : ""} · ${q.topic})`,
        answers ? `   Answer: ${q.answer}` : "",
      ].filter(Boolean).join("\n"),
    ),
  ].join("\n\n");
}

function Generator({ skills, onSkills }: { skills: TeachingSkill[]; onSkills: () => void }) {
  const { email } = useApp();
  const { classrooms, post } = useClassrooms();
  const mine = classrooms.filter((c) => c.owner === email);
  const courses = allCourses();
  const myCodes = [...new Set(mine.map((c) => c.courseCode).filter(Boolean))] as string[];
  const [code, setCode] = useState(myCodes[0] ?? courses[0]?.code ?? "");
  const cif = getCif(code);
  const [topics, setTopics] = useState<string[]>([]);
  const [blooms, setBlooms] = useState<BloomLevel[]>(["Understand", "Apply", "Analyze"]);
  const [types, setTypes] = useState<QType[]>(["MCQ", "Short answer", "Long answer"]);
  const [count, setCount] = useState(6);
  const [difficulty, setDifficulty] = useState<Difficulty | "Mixed">("Mixed");
  const [purpose, setPurpose] = useState("In-class quiz");
  const [skillId, setSkillId] = useState(skills[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [res, setRes] = useState<QuestionResponse | null>(null);
  const [answers, setAnswers] = useState(true);
  const [postTo, setPostTo] = useState("");
  const [posted, setPosted] = useState(false);
  const skill = skills.find((s) => s.id === skillId);

  const sortedCourses = useMemo(() => [...courses].sort((a, b) => Number(myCodes.includes(b.code)) - Number(myCodes.includes(a.code)) || a.code.localeCompare(b.code)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [courses, myCodes.join()]);

  async function generate() {
    setBusy(true); setError(""); setPosted(false);
    try {
      const r = await fetch("/api/teaching/questions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ courseCode: code, topics, blooms, types, count, difficulty, purpose, skill: skill && { name: skill.name, writing: skill.writing, teaching: skill.teaching, samples: skill.samples } }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Failed");
      setRes(j);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const title = `${purpose}: ${cif?.code ?? code}${topics.length ? ` · ${topics.slice(0, 2).join(", ")}${topics.length > 2 ? "…" : ""}` : ""}`;
  const text = res ? questionsText(`${title}\n${res.course}`, res.questions, answers) : "";
  const postRooms = mine.filter((c) => !cif || c.courseCode === cif.code);

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[380px_1fr]">
      <div className="card space-y-5 p-5 lg:sticky lg:top-6">
        <Field label="Course">
          <select className={inputCls} value={code} onChange={(e) => { setCode(e.target.value); setTopics([]); }}>
            {sortedCourses.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.title}{myCodes.includes(c.code) ? " (your class)" : ""}</option>)}
          </select>
        </Field>
        <div>
          <div className="flex items-baseline justify-between">
            <span className="text-[13px] font-medium text-ink-2">Syllabus topics</span>
            <span className="text-[12px] text-muted">{topics.length ? `${topics.length} chosen` : "none chosen: the first unit is used"}</span>
          </div>
          <div className="mt-2 max-h-[300px] space-y-3 overflow-y-auto pr-1">
            {(cif?.units ?? []).map((u, i) => {
              const all = u.topics.every((t) => topics.includes(t));
              return (
                <div key={i}>
                  <button className="text-left text-[12.5px] font-semibold text-ink hover:text-brand-ink" onClick={() => setTopics((l) => (all ? l.filter((t) => !u.topics.includes(t)) : [...new Set([...l, ...u.topics])]))}>
                    Unit {i + 1}: {u.title}
                  </button>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {u.topics.map((t) => (
                      <button key={t} onClick={() => setTopics((l) => toggle(l, t))}
                        className={clsx("rounded-full border px-2 py-0.5 text-[12px]", topics.includes(t) ? "border-brand bg-brand-soft text-brand-ink" : "border-line text-ink-2 hover:border-line-strong")}>
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
            {!cif?.units.length && <p className="text-[13px] text-muted">This course has no syllabus units in its CIF.</p>}
          </div>
        </div>
        <div>
          <span className="text-[13px] font-medium text-ink-2">Bloom levels</span>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {BLOOMS.map((b) => (
              <button key={b} onClick={() => setBlooms((l) => toggle(l, b))}
                className={clsx("rounded-full border px-2.5 py-0.5 text-[12.5px]", blooms.includes(b) ? "border-orange bg-orange/10 text-orange" : "border-line text-ink-2")}>{b}</button>
            ))}
          </div>
        </div>
        <div>
          <span className="text-[13px] font-medium text-ink-2">Question types</span>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {QTYPES.map((t) => (
              <button key={t} onClick={() => setTypes((l) => toggle(l, t))}
                className={clsx("rounded-full border px-2.5 py-0.5 text-[12.5px]", types.includes(t) ? "border-brand bg-brand-soft text-brand-ink" : "border-line text-ink-2")}>{t}</button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="How many"><input type="number" min={1} max={30} className={inputCls} value={count} onChange={(e) => setCount(Number(e.target.value) || 1)} /></Field>
          <Field label="Difficulty">
            <select className={inputCls} value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty | "Mixed")}>
              {["Mixed", "Easy", "Medium", "Hard"].map((d) => <option key={d}>{d}</option>)}
            </select>
          </Field>
          <Field label="For">
            <select className={inputCls} value={purpose} onChange={(e) => setPurpose(e.target.value)}>
              {["In-class quiz", "Tutorial sheet", "Assignment", "Mid-term paper", "End-term paper", "Viva", "Revision for slow learners"].map((d) => <option key={d}>{d}</option>)}
            </select>
          </Field>
          <Field label="Teaching skill">
            <select className={inputCls} value={skillId} onChange={(e) => (e.target.value === "__new" ? onSkills() : setSkillId(e.target.value))}>
              <option value="">None</option>
              {skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              <option value="__new">+ Create a skill…</option>
            </select>
          </Field>
        </div>
        <Button className="w-full" onClick={generate} disabled={busy || !code || !blooms.length || !types.length}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} {busy ? "Writing questions…" : "Generate questions"}
        </Button>
        {error && <p className="text-[13px] text-orange">{error}</p>}
      </div>

      <div className="min-w-0">
        {!res ? (
          <Empty title="Questions appear here">
            Pick topics from the syllabus, the Bloom levels you want to test and your teaching skill. Each question is tagged with its topic, level and course outcome.
          </Empty>
        ) : (
          <div className="space-y-3">
            <div className="card flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <div>
                <p className="text-[14px] font-semibold text-ink">{res.questions.length} questions · {res.course}</p>
                <p className="text-[12px] text-muted">{res.source === "claude" ? `Written by Claude${skill ? ` in the "${skill.name}" style` : ""}` : "Template questions"}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-1.5 text-[13px] text-ink-2"><input type="checkbox" checked={answers} onChange={(e) => setAnswers(e.target.checked)} /> Answers</label>
                <Button size="sm" variant="ghost" onClick={() => navigator.clipboard?.writeText(text)}><Copy className="size-4" /> Copy</Button>
                <Button size="sm" variant="ghost" onClick={() => printText(title, text)}><Printer className="size-4" /> Print</Button>
              </div>
            </div>
            {res.warnings.map((w) => <p key={w} className="rounded-xl bg-orange/10 px-4 py-2 text-[13px] text-orange">{w}</p>)}
            <div className="card flex flex-wrap items-center gap-3 px-5 py-3">
              <SaveToWorkspace kind="questions" title={title} body={text} />
              {postRooms.length > 0 && (
                <div className="flex items-center gap-2">
                  <select className={clsx(inputCls, "w-auto py-1 text-[13px]")} value={postTo || postRooms[0].id} onChange={(e) => { setPostTo(e.target.value); setPosted(false); }}>
                    {postRooms.map((r) => <option key={r.id} value={r.id}>{r.name} · {r.section}</option>)}
                  </select>
                  <Button size="sm" variant="secondary" disabled={posted} onClick={() => { post(postTo || postRooms[0].id, email, questionsText(title, res.questions, false)); setPosted(true); }}>
                    <Send className="size-4" /> {posted ? "Posted (without answers)" : "Post to classroom"}
                  </Button>
                </div>
              )}
            </div>
            {res.questions.map((q, i) => (
              <article key={i} className="card p-5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 font-mono text-[12px] text-muted">Q{i + 1}</span>
                  <Chip tone="brand">{q.type}</Chip>
                  <Chip tone="orange">{q.bloom}</Chip>
                  <Chip>{q.difficulty}</Chip>
                  {q.outcome && <Chip>{q.outcome}</Chip>}
                  {q.marks > 0 && <Chip>{q.marks} mark{q.marks === 1 ? "" : "s"}</Chip>}
                  <button className="ml-auto text-muted hover:text-orange" aria-label="Remove question" onClick={() => setRes({ ...res, questions: res.questions.filter((_, j) => j !== i) })}><X className="size-4" /></button>
                </div>
                <p className="mt-3 whitespace-pre-wrap text-[15px] leading-relaxed text-ink">{q.question}</p>
                {q.options.length > 0 && (
                  <ol className="mt-2 space-y-1 text-[14px] text-ink-2">
                    {q.options.map((o, j) => <li key={j}><span className="font-mono text-muted">{String.fromCharCode(97 + j)})</span> {o}</li>)}
                  </ol>
                )}
                {answers && <p className="mt-3 rounded-xl bg-sunken px-3 py-2 text-[13.5px] text-ink-2"><span className="font-medium text-ink">Answer: </span>{q.answer}</p>}
                <p className="mt-2 text-[12px] text-muted">{q.topic}{q.teaching_note ? ` · ${q.teaching_note}` : ""}</p>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function printText(title: string, text: string) {
  const w = window.open("", "_blank");
  if (!w) return;
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  w.document.write(`<!doctype html><title>${esc(title)}</title><style>body{font:14px/1.6 Georgia,serif;max-width:720px;margin:40px auto;padding:0 20px}pre{white-space:pre-wrap;font:inherit}</style><pre>${esc(text)}</pre><script>print()</script>`);
  w.document.close();
}
