"use client";

import clsx from "clsx";
import { ArrowUp, BookOpen, CheckCircle2, Loader2, MessageCircleQuestion, PencilLine, RotateCcw, Target, XCircle } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/providers";
import { useViewer } from "@/lib/viewer";
import { rollFromEmail, timeAgo, useClassrooms } from "@/lib/classrooms";
import { getCif, useCourses } from "@/lib/knowledge";
import { today, useAcademics } from "@/lib/academics";
import { useTutor, type Doubt, type QuizQuestion, type TutorAnswer } from "@/lib/tutor";
import { Button, Chip, Empty, Page, Stat, Tabs, inputCls } from "@/components/ui";
import type { CIF, Classroom } from "@/lib/types";

// Course tutor. Students ask doubts and take practice quizzes, both grounded
// in the course's CIF and what the instructor shared in the classroom.
// Faculty see every doubt, confirm or correct the answers, and see which
// topics confuse the class most.

export function TutorPage() {
  const { role } = useApp();
  return role === "faculty" ? <FacultyDoubts /> : <StudentTutor />;
}

// ---------------- student ----------------

function StudentTutor() {
  const { email } = useViewer();
  const { classrooms } = useClassrooms();
  const courses = useCourses();
  const mine = classrooms.filter((c) => c.courseCode && getCif(c.courseCode) && c.members.some((m) => m.email === email));
  const [code, setCode] = useState(mine[0]?.courseCode ?? courses[0]?.code ?? "");
  const [tab, setTab] = useState<"ask" | "quiz">("ask");
  const cif = getCif(code);
  const room = mine.find((r) => r.courseCode === code);

  return (
    <Page wide title="Course tutor" subtitle="Ask a doubt any time, or take a quick practice quiz. Answers follow your course's syllabus, and your instructor checks them."
      action={
        <select value={code} onChange={(e) => setCode(e.target.value)} className={clsx(inputCls, "w-auto min-w-[260px]")}>
          {mine.length > 0 && <optgroup label="My classes">{mine.map((r) => <option key={r.id} value={r.courseCode}>{r.courseCode} · {r.name}</option>)}</optgroup>}
          <optgroup label="All courses">{courses.filter((c) => !mine.some((r) => r.courseCode === c.code)).map((c) => <option key={c.code} value={c.code}>{c.code} · {c.title}</option>)}</optgroup>
        </select>
      }>
      <Tabs value={tab} onChange={setTab} items={[{ id: "ask", label: "Ask a doubt" }, { id: "quiz", label: "Practice quiz" }]} />
      <div className="mt-5">
        {!cif ? <Empty title="Choose a course" /> : tab === "ask" ? <Ask key={cif.code} cif={cif} room={room} /> : <Quiz key={cif.code} cif={cif} room={room} />}
      </div>
    </Page>
  );
}

function AnswerBody({ d, compact }: { d: Pick<Doubt, "answer" | "topic" | "unit" | "outcome" | "inSyllabus" | "status" | "facultyNote">; compact?: boolean }) {
  return (
    <div>
      {d.status === "corrected" && d.facultyNote && (
        <div className="mb-3 rounded-xl border border-orange/30 bg-orange/[0.06] px-4 py-3">
          <p className="flex items-center gap-1.5 text-[12px] font-medium text-orange"><PencilLine className="size-3.5" /> Your instructor added a correction</p>
          <p className="mt-1 whitespace-pre-line text-[14px] leading-relaxed text-ink">{d.facultyNote}</p>
        </div>
      )}
      <div className={clsx("space-y-2.5 leading-relaxed text-ink", compact ? "text-[13.5px]" : "text-[14.5px]")}>
        {d.answer.split(/\n{2,}/).map((p, i) => <p key={i} className="whitespace-pre-line">{p}</p>)}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {d.unit && <Chip tone="brand"><BookOpen className="size-3" /> {d.unit}</Chip>}
        {d.topic && <Chip>{d.topic}</Chip>}
        {d.outcome && <Chip>{d.outcome}</Chip>}
        {d.inSyllabus !== "Yes" && <Chip tone="orange">{d.inSyllabus === "No" ? "Outside the syllabus" : "Partly in the syllabus"}</Chip>}
        {d.status === "verified" && <Chip tone="green"><CheckCircle2 className="size-3" /> Checked by your instructor</Chip>}
      </div>
    </div>
  );
}

function Ask({ cif, room }: { cif: CIF; room?: Classroom }) {
  const { email } = useViewer();
  const { doubts, addDoubt } = useTutor();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [followups, setFollowups] = useState<string[]>([]);
  const end = useRef<HTMLDivElement>(null);
  const thread = doubts.filter((d) => d.email === email && d.courseCode === cif.code).slice(0, 12).reverse();
  useEffect(() => { end.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [thread.length, busy]);

  const send = async (text: string) => {
    const question = text.trim();
    if (!question || busy) return;
    setBusy(true); setError(null); setQ("");
    try {
      const materials = room?.posts.map((p) => p.text).join("\n\n");
      const r = await fetch("/api/tutor/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ courseCode: cif.code, question, materials, history: thread.slice(-3).map((d) => ({ q: d.question, a: d.answer })) }) });
      const j = (await r.json()) as TutorAnswer & { error?: string };
      if (!r.ok) throw new Error(j.error);
      const { warnings, ...rest } = j;
      addDoubt({ ...rest, email, classroomId: room?.id, courseCode: cif.code, question });
      setWarning(warnings[0] ?? null);
      setFollowups(j.followups);
    } catch (e) {
      setError((e as Error).message || "The tutor could not answer. Try again.");
      setQ(question);
    } finally { setBusy(false); }
  };

  const starters = cif.units.slice(0, 3).map((u) => `Explain ${u.topics[0] ?? u.title} with an example`);
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
      <section className="card flex min-h-[520px] flex-col overflow-hidden">
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {!thread.length && !busy && (
            <div className="py-10 text-center">
              <span className="mx-auto grid size-11 place-items-center rounded-2xl bg-brand-soft text-brand-ink"><MessageCircleQuestion className="size-5" /></span>
              <p className="mt-3 text-[15px] font-semibold text-ink">Stuck on something in {cif.title}?</p>
              <p className="mx-auto mt-1 max-w-[46ch] text-[13.5px] text-ink-2">Ask in your own words. The tutor knows this course&apos;s syllabus and what your instructor shared in class.</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {starters.map((s) => <button key={s} onClick={() => send(s)} className="rounded-full border border-line-strong px-3 py-1.5 text-[12.5px] text-ink-2 hover:border-brand hover:text-ink">{s}</button>)}
              </div>
            </div>
          )}
          {thread.map((d) => (
            <div key={d.id} className="space-y-3">
              <div className="flex justify-end"><p className="max-w-[80%] rounded-2xl rounded-br-md bg-brand px-4 py-2.5 text-[14px] text-white">{d.question}</p></div>
              <div className="max-w-[92%]"><AnswerBody d={d} /></div>
            </div>
          ))}
          {busy && <p className="flex items-center gap-2 text-[13.5px] text-muted"><Loader2 className="size-4 animate-spin" /> Thinking about your question…</p>}
          <div ref={end} />
        </div>
        {(followups.length > 0 || warning || error) && (
          <div className="space-y-2 border-t border-line px-5 py-3">
            {error && <p className="text-[12.5px] text-orange">{error}</p>}
            {warning && <p className="text-[12px] text-muted">{warning}</p>}
            {followups.length > 0 && <div className="flex flex-wrap gap-1.5">{followups.map((f) => <button key={f} onClick={() => send(f)} className="rounded-full bg-sunken px-3 py-1 text-[12.5px] text-ink-2 hover:text-ink">{f}</button>)}</div>}
          </div>
        )}
        <form onSubmit={(e) => { e.preventDefault(); send(q); }} className="flex items-end gap-2 border-t border-line p-3">
          <textarea rows={1} value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Ask about ${cif.title}…`}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(q); } }}
            className={clsx(inputCls, "max-h-40 min-h-[42px] resize-none")} />
          <Button type="submit" disabled={!q.trim() || busy} aria-label="Ask" className="size-[42px] !px-0"><ArrowUp className="size-4" /></Button>
        </form>
      </section>
      <aside className="card h-fit p-5">
        <p className="label">Syllabus</p>
        <ol className="mt-3 space-y-3">
          {cif.units.map((u, i) => (
            <li key={u.title}>
              <p className="text-[13px] font-medium text-ink">{i + 1}. {u.title}</p>
              <p className="mt-0.5 text-[12px] leading-relaxed text-muted">{u.topics.join(" · ")}</p>
            </li>
          ))}
        </ol>
      </aside>
    </div>
  );
}

function Quiz({ cif, room }: { cif: CIF; room?: Classroom }) {
  const { email } = useViewer();
  const { addAttempt, attempts } = useTutor();
  const { logStudy } = useAcademics();
  const [units, setUnits] = useState<string[]>([]);
  const [count, setCount] = useState(8);
  const [busy, setBusy] = useState(false);
  const [qs, setQs] = useState<QuizQuestion[] | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [picked, setPicked] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const past = attempts.filter((a) => a.email === email && a.courseCode === cif.code).slice(0, 5);

  const start = async () => {
    setBusy(true); setQs(null); setPicked({}); setSubmitted(false); setWarning(null);
    try {
      const topics = cif.units.filter((u) => !units.length || units.includes(u.title)).flatMap((u) => u.topics);
      const r = await fetch("/api/tutor/quiz", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ courseCode: cif.code, topics, count }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setQs(j.questions); setWarning(j.warnings?.[0] ?? null);
    } catch (e) {
      setWarning(`Could not make a quiz: ${(e as Error).message}`);
    } finally { setBusy(false); }
  };

  const submit = () => {
    if (!qs) return;
    setSubmitted(true);
    const perTopic: Record<string, { right: number; total: number }> = {};
    qs.forEach((q, i) => {
      const t = (perTopic[q.topic] ??= { right: 0, total: 0 });
      t.total++;
      if (picked[i] === q.correct) t.right++;
    });
    const score = qs.filter((q, i) => picked[i] === q.correct).length;
    addAttempt({ email, classroomId: room?.id, courseCode: cif.code, score, total: qs.length, perTopic });
    if (room) for (const t of Object.keys(perTopic)) logStudy({ email, classroomId: room.id, date: today(), minutes: Math.max(5, perTopic[t].total * 2), topic: t, source: "practice" });
  };

  const score = qs ? qs.filter((q, i) => picked[i] === q.correct).length : 0;
  const weak = qs && submitted ? [...new Set(qs.filter((q, i) => picked[i] !== q.correct).map((q) => q.topic))] : [];

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
      <div className="space-y-4">
        {!qs && (
          <section className="card p-5">
            <h2 className="text-[15px] font-semibold text-ink">What do you want to practise?</h2>
            <p className="mt-1 text-[12.5px] text-muted">Pick units, or leave all unselected for the whole course.</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {cif.units.map((u) => {
                const on = units.includes(u.title);
                return <button key={u.title} onClick={() => setUnits(on ? units.filter((x) => x !== u.title) : [...units, u.title])}
                  className={clsx("rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition-colors", on ? "border-brand bg-brand-soft text-brand-ink" : "border-line-strong text-ink-2 hover:text-ink")}>{u.title}</button>;
              })}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <div className="inline-flex rounded-xl bg-sunken p-1">
                {[5, 8, 10].map((n) => <button key={n} onClick={() => setCount(n)} className={clsx("h-8 rounded-lg px-3 text-[13px] font-medium", count === n ? "bg-surface text-ink shadow-sm" : "text-muted")}>{n} questions</button>)}
              </div>
              <Button onClick={start} disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Target className="size-4" />} Start quiz</Button>
            </div>
            {warning && <p className="mt-3 text-[12.5px] text-orange">{warning}</p>}
          </section>
        )}
        {qs && (
          <>
            {submitted && (
              <section className="card flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                  <p className="font-display text-[34px] font-semibold leading-none tracking-[-0.02em] text-ink">{score}<span className="text-[20px] text-muted">/{qs.length}</span></p>
                  <p className="mt-1.5 text-[13px] text-ink-2">{weak.length ? `Revise: ${weak.join(", ")}` : "All correct. Nicely done."}</p>
                </div>
                <Button variant="secondary" onClick={() => { setQs(null); setSubmitted(false); }}><RotateCcw className="size-4" /> New quiz</Button>
              </section>
            )}
            {qs.map((q, i) => (
              <section key={i} className="card p-5">
                <p className="text-[12px] text-muted">Question {i + 1} · {q.topic}</p>
                <p className="mt-1 text-[15px] font-medium leading-snug text-ink">{q.question}</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {q.options.map((o, j) => {
                    const chosen = picked[i] === j;
                    const right = submitted && j === q.correct;
                    const wrong = submitted && chosen && j !== q.correct;
                    return (
                      <button key={j} disabled={submitted} onClick={() => setPicked({ ...picked, [i]: j })}
                        className={clsx("flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-left text-[13.5px] transition-colors",
                          right ? "border-emerald-500 bg-emerald-500/10 text-ink" : wrong ? "border-orange bg-orange/10 text-ink" : chosen ? "border-brand bg-brand-soft text-ink" : "border-line-strong text-ink-2 hover:border-brand")}>
                        <span className="font-mono text-[12px] text-muted">{"ABCD"[j]}</span>
                        <span className="flex-1">{o}</span>
                        {right && <CheckCircle2 className="size-4 shrink-0 text-emerald-500" />}
                        {wrong && <XCircle className="size-4 shrink-0 text-orange" />}
                      </button>
                    );
                  })}
                </div>
                {submitted && <p className="mt-3 text-[13px] leading-relaxed text-ink-2">{q.explain}</p>}
              </section>
            ))}
            {!submitted && (
              <div className="flex items-center gap-3">
                <Button onClick={submit} disabled={Object.keys(picked).length < qs.length}>Submit answers</Button>
                <span className="text-[12.5px] text-muted">{Object.keys(picked).length}/{qs.length} answered</span>
              </div>
            )}
            {warning && <p className="text-[12px] text-muted">{warning}</p>}
          </>
        )}
      </div>
      <aside className="card h-fit p-5">
        <p className="label">Your recent scores</p>
        {past.length ? (
          <ul className="mt-3 space-y-2.5">
            {past.map((a) => (
              <li key={a.id}>
                <div className="flex items-baseline justify-between text-[13px]"><span className="text-ink-2">{timeAgo(a.at)}</span><span className="font-mono text-ink">{a.score}/{a.total}</span></div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-sunken"><div className={clsx("h-full rounded-full", a.score / a.total < 0.5 ? "bg-orange" : "bg-brand")} style={{ width: `${(a.score / a.total) * 100}%` }} /></div>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-[13px] text-ink-2">No quizzes yet. Scores also count as study time on your progress page.</p>}
      </aside>
    </div>
  );
}

// ---------------- faculty ----------------

function FacultyDoubts() {
  const { email } = useViewer();
  const { classrooms } = useClassrooms();
  const { doubts, attempts, reviewDoubt, ready } = useTutor();
  const rooms = classrooms.filter((c) => c.owner === email && c.courseCode);
  const [roomId, setRoomId] = useState("");
  const room = rooms.find((r) => r.id === roomId) ?? rooms[0];
  const [filter, setFilter] = useState<"open" | "all">("open");
  const [editing, setEditing] = useState<{ id: string; note: string } | null>(null);

  const data = useMemo(() => {
    if (!room) return null;
    const list = doubts.filter((d) => d.classroomId === room.id || (!d.classroomId && d.courseCode === room.courseCode));
    const byTopic = new Map<string, number>();
    list.forEach((d) => d.topic && byTopic.set(d.topic, (byTopic.get(d.topic) ?? 0) + 1));
    const topics = [...byTopic.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
    const quizzes = attempts.filter((a) => a.classroomId === room.id);
    const acc = new Map<string, { right: number; total: number }>();
    quizzes.forEach((a) => Object.entries(a.perTopic).forEach(([t, v]) => { const x = acc.get(t) ?? { right: 0, total: 0 }; acc.set(t, { right: x.right + v.right, total: x.total + v.total }); }));
    const weakest = [...acc.entries()].map(([t, v]) => ({ t, pct: (v.right / v.total) * 100, n: v.total })).sort((a, b) => a.pct - b.pct).slice(0, 5);
    const avg = quizzes.length ? (quizzes.reduce((s, a) => s + a.score / a.total, 0) / quizzes.length) * 100 : null;
    return { list, topics, weakest, avg, quizzes };
  }, [room, doubts, attempts]);

  if (!ready) return <Page title="Student doubts"><div className="h-40" /></Page>;
  if (!room || !data) return <Page title="Student doubts" eyebrow="Teaching"><Empty title="No linked classrooms">Link a classroom to a course. Doubts your students ask the course tutor show up here.</Empty></Page>;

  const open = data.list.filter((d) => d.status === "open");
  const shown = filter === "open" ? open : data.list;
  const maxTopic = data.topics[0]?.[1] ?? 1;

  return (
    <Page wide eyebrow="Teaching" title="Student doubts"
      subtitle="What your students ask the course tutor outside class. Confirm or correct the answers, and see which topics need a recap."
      action={
        <select value={room.id} onChange={(e) => setRoomId(e.target.value)} className={clsx(inputCls, "w-auto min-w-[240px]")}>
          {rooms.map((r) => <option key={r.id} value={r.id}>{r.name} · {r.section}</option>)}
        </select>
      }>
      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="Doubts asked" value={data.list.length} hint={`${new Set(data.list.map((d) => d.email)).size} students`} />
        <Stat label="Waiting for you" value={open.length} hint="answers not yet checked" />
        <Stat label="Practice quizzes" value={data.quizzes.length} hint="taken by this class" />
        <Stat label="Average quiz score" value={data.avg === null ? "–" : `${data.avg.toFixed(0)}%`} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="text-[15px] font-semibold text-ink">Most asked about</h2>
          {data.topics.length ? (
            <ul className="mt-3 space-y-2.5">
              {data.topics.map(([t, n]) => (
                <li key={t}>
                  <div className="flex justify-between text-[13px]"><span className="text-ink">{t}</span><span className="font-mono text-muted">{n}</span></div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-sunken"><div className="h-full rounded-full bg-brand" style={{ width: `${(n / maxTopic) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-[13px] text-ink-2">No doubts yet.</p>}
        </section>
        <section className="card p-5">
          <h2 className="text-[15px] font-semibold text-ink">Weakest in practice quizzes</h2>
          {data.weakest.length ? (
            <ul className="mt-3 space-y-2.5">
              {data.weakest.map((w) => (
                <li key={w.t}>
                  <div className="flex justify-between text-[13px]"><span className="text-ink">{w.t}</span><span className={clsx("font-mono", w.pct < 50 ? "text-orange" : "text-muted")}>{w.pct.toFixed(0)}%</span></div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-sunken"><div className={clsx("h-full rounded-full", w.pct < 50 ? "bg-orange" : "bg-brand")} style={{ width: `${w.pct}%` }} /></div>
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-[13px] text-ink-2">No quizzes taken yet.</p>}
        </section>
      </div>

      <section className="mt-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-[15px] font-semibold text-ink">Doubts</h2>
          <Tabs value={filter} onChange={setFilter} items={[{ id: "open", label: "Needs a check", count: open.length }, { id: "all", label: "All", count: data.list.length }]} />
        </div>
        {!shown.length && <Empty title={filter === "open" ? "All caught up" : "No doubts yet"}>{filter === "open" ? "Every answer has been checked." : undefined}</Empty>}
        <div className="space-y-3">
          {shown.map((d) => (
            <article key={d.id} className="card p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-[12.5px] text-muted"><span className="font-mono uppercase text-ink-2">{rollFromEmail(d.email)}</span> · {timeAgo(d.createdAt)}</p>
                {d.status === "verified" && <Chip tone="green">Confirmed</Chip>}
                {d.status === "corrected" && <Chip tone="orange">Corrected</Chip>}
              </div>
              <p className="mt-1.5 text-[15px] font-medium text-ink">{d.question}</p>
              <div className="mt-3 rounded-xl bg-sunken/70 px-4 py-3"><AnswerBody d={{ ...d, status: d.status === "verified" ? "open" : d.status }} compact /></div>
              {editing?.id === d.id ? (
                <form className="mt-3" onSubmit={(e) => { e.preventDefault(); reviewDoubt(d.id, "corrected", editing.note.trim()); setEditing(null); }}>
                  <textarea autoFocus rows={3} className={inputCls} placeholder="What should the student know instead? They see this above the tutor's answer." value={editing.note} onChange={(e) => setEditing({ ...editing, note: e.target.value })} />
                  <div className="mt-2 flex gap-2">
                    <Button size="sm" type="submit" disabled={!editing.note.trim()}>Send correction</Button>
                    <Button size="sm" variant="ghost" type="button" onClick={() => setEditing(null)}>Cancel</Button>
                  </div>
                </form>
              ) : d.status === "open" && (
                <div className="mt-3 flex gap-2">
                  <Button size="sm" onClick={() => reviewDoubt(d.id, "verified")}><CheckCircle2 className="size-4" /> Answer is right</Button>
                  <Button size="sm" variant="secondary" onClick={() => setEditing({ id: d.id, note: "" })}><PencilLine className="size-4" /> Add a correction</Button>
                </div>
              )}
            </article>
          ))}
        </div>
      </section>
    </Page>
  );
}
