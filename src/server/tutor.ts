import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { MODEL } from "@/server/okf/parse-cif";
import { hasClaude } from "@/server/claude";
import { loadKnowledge } from "@/server/knowledge";
import type { CIF } from "@/lib/types";
import type { QuizQuestion, TutorAnswer } from "@/lib/tutor";

// The course tutor. Every answer is grounded in the course's CIF (units,
// topics, outcomes, books) and whatever the instructor shared in the
// classroom, so students get help that matches what is actually taught.

export interface AskRequest { courseCode: string; question: string; history?: { q: string; a: string }[]; materials?: string }
export interface QuizRequest { courseCode: string; topics: string[]; count: number }
export interface QuizResponse { questions: QuizQuestion[]; source: "claude" | "rules"; warnings: string[] }

async function courseOf(code: string) {
  const { courses } = await loadKnowledge();
  const cif = courses.find((c) => c.code.toLowerCase() === code.toLowerCase());
  if (!cif) throw new Error("That course is not in the knowledge graph");
  return { cif, courses };
}

const syllabusText = (cif: CIF) =>
  `${cif.description}\n\nUnits:\n${cif.units.map((u, i) => `Unit ${i + 1}: ${u.title} (${u.hours} h): ${u.topics.join("; ")}`).join("\n")}\n\nCourse outcomes:\n${cif.outcomes.map((o) => `${o.id}: ${o.text}`).join("\n")}\n\nBooks: ${[...cif.textbooks, ...cif.references].slice(0, 4).join(" | ")}`;

// ---------------- ask ----------------

const AnswerOut = z.object({
  answer: z.string().describe("Plain text, no markdown symbols. 2 to 4 short paragraphs separated by blank lines. Lead with the direct answer, then a small concrete example."),
  topic: z.string().describe("The syllabus topic this is about, copied exactly from the list, or empty"),
  unit: z.string().describe("The unit title it belongs to, copied exactly, or empty"),
  outcome: z.string().describe("Course outcome id like CO2, or empty"),
  in_syllabus: z.enum(["Yes", "Partly", "No"]),
  followups: z.array(z.string()).describe("Exactly 3 short follow-up questions the student could ask next"),
});

export async function ask(req: AskRequest): Promise<TutorAnswer> {
  const { cif } = await courseOf(req.courseCode);
  if (!hasClaude()) return askRules(cif, req.question);
  try {
    const client = new Anthropic();
    const history = (req.history ?? []).slice(-4).flatMap((h) => [{ role: "user" as const, content: h.q }, { role: "assistant" as const, content: h.a }]);
    const res = await client.messages.parse({
      model: MODEL,
      max_tokens: 4000,
      system: `You are the course tutor for ${cif.code} ${cif.title} at LNMIIT Jaipur. Students ask you doubts outside class. Explain like a patient senior teaching assistant: clear, short, concrete, Indian-English academic style. Stay within what this course teaches and use its terminology. If a question is outside the syllabus, say so in one line and still give a brief helpful pointer. If the student asks you to solve a graded assignment, explain the method with a different example instead of giving the final answer.\n\n<course>\n${syllabusText(cif)}\n</course>${req.materials ? `\n\n<shared_by_instructor>\n${req.materials.slice(0, 12000)}\n</shared_by_instructor>` : ""}`,
      messages: [...history, { role: "user", content: req.question }],
      output_config: { format: zodOutputFormat(AnswerOut) },
    });
    const o = res.parsed_output;
    if (!o) throw new Error("No structured output");
    return { answer: o.answer, topic: o.topic, unit: o.unit, outcome: o.outcome, inSyllabus: o.in_syllabus, followups: o.followups.slice(0, 3), source: "claude", warnings: [] };
  } catch (e) {
    console.error("tutor: Claude failed", e);
    const out = askRules(cif, req.question);
    out.warnings.push("The tutor could not reach Claude, so this answer only points to the syllabus.");
    return out;
  }
}

const STOP = new Set("a an and are as at be by can do does for from how i in is it its me my of on or the to what when where which who why with you your explain difference between define meaning mean use used".split(" "));
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.slice(0, 6));
const overlap = (a: string[], b: string[]) => a.filter((w) => b.includes(w)).length;

function askRules(cif: CIF, question: string): TutorAnswer {
  const q = words(question);
  const scored = cif.units.flatMap((u, i) => u.topics.map((t) => ({ u, i, t, s: overlap(q, words(t)) * 3 + overlap(q, words(u.title)) })))
    .sort((a, b) => b.s - a.s);
  const best = scored[0]?.s ? scored[0] : null;
  const unitOnly = !best ? cif.units.map((u, i) => ({ u, i, s: overlap(q, words(u.title)) })).sort((a, b) => b.s - a.s)[0] : null;
  const hit = best ?? (unitOnly?.s ? { ...unitOnly, t: "" } : null);
  const co = cif.outcomes.map((o) => ({ o, s: overlap([...q, ...words(hit?.t ?? ""), ...words(hit?.u.title ?? "")], words(o.text)) })).sort((a, b) => b.s - a.s)[0];
  const book = cif.textbooks[0] ?? cif.references[0];
  const warnings = ["Add ANTHROPIC_API_KEY to .env.local for full explanations. Without it the tutor shows where the topic is in the syllabus."];

  if (!hit)
    return {
      answer: `I could not find this in the ${cif.code} ${cif.title} syllabus. It may be outside the course, or worded differently from the CIF.\n\nThe course covers: ${cif.units.map((u) => u.title).join(", ")}. Try asking with a term from one of these units, or send the doubt to your instructor.`,
      topic: "", unit: "", outcome: "", inSyllabus: "No", followups: cif.units.slice(0, 3).map((u) => `What is covered in ${u.title}?`), source: "rules", warnings,
    };

  const siblings = hit.u.topics.filter((t) => t !== hit.t).slice(0, 5);
  return {
    answer: `${hit.t ? `${hit.t} is` : "This is"} taught in Unit ${hit.i + 1}, ${hit.u.title}${hit.u.hours ? ` (${hit.u.hours} hours of class)` : ""}, of ${cif.code} ${cif.title}.\n\nThe same unit also covers ${siblings.join(", ")}, so revise them together: questions often connect them.${book ? `\n\nRead it in the course textbook: ${book}` : ""}${co?.s ? `\n\nThis supports ${co.o.id}: ${co.o.text}` : ""}`,
    topic: hit.t, unit: hit.u.title, outcome: co?.s ? co.o.id : "", inSyllabus: "Yes",
    followups: [hit.t && `Give me a practice quiz on ${hit.t}`, siblings[0] && `How is ${siblings[0]} related to ${hit.t || hit.u.title}?`, `What should I know about ${hit.u.title} for the exam?`].filter(Boolean) as string[],
    source: "rules", warnings,
  };
}

// ---------------- quiz ----------------

const QuizOut = z.object({
  questions: z.array(z.object({
    question: z.string(),
    options: z.array(z.string()).describe("Exactly 4 options, plausible distractors, no 'all of the above'"),
    correct: z.number().int().describe("0-based index of the correct option"),
    explain: z.string().describe("One or two sentences: why the answer is right and the common mistake"),
    topic: z.string().describe("Syllabus topic tested, copied exactly from the request"),
  })),
});

export async function quiz(req: QuizRequest): Promise<QuizResponse> {
  const { cif, courses } = await courseOf(req.courseCode);
  const count = Math.max(3, Math.min(15, req.count || 8));
  const topics = req.topics.length ? req.topics : cif.units.flatMap((u) => u.topics);
  if (hasClaude()) {
    try {
      const client = new Anthropic();
      const res = await client.messages.parse({
        model: MODEL,
        max_tokens: 8000,
        system: "You write practice multiple-choice questions for engineering students revising before exams. Test understanding and application, not trivia or definitions only. Mix easy and medium. Each question has exactly one correct option; shuffle where the correct option appears.",
        messages: [{ role: "user", content: `<course code="${cif.code}" title="${cif.title}">\n${syllabusText(cif)}\n</course>\n\nWrite ${count} MCQs spread across these topics: ${topics.join("; ")}` }],
        output_config: { format: zodOutputFormat(QuizOut) },
      });
      const qs = res.parsed_output?.questions.filter((q) => q.options.length === 4 && q.correct >= 0 && q.correct < 4) ?? [];
      if (qs.length) return { questions: qs, source: "claude", warnings: [] };
    } catch (e) {
      console.error("tutor quiz: Claude failed", e);
    }
  }
  return { questions: quizRules(cif, courses, topics, count), source: "rules", warnings: ["These check where topics sit in the syllabus. Add ANTHROPIC_API_KEY for concept questions on each topic."] };
}

function shuffle<T>(a: T[], seed: number) {
  const x = [...a];
  let r = seed;
  for (let i = x.length - 1; i > 0; i--) { r = (r * 9301 + 49297) % 233280; const j = Math.floor((r / 233280) * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; }
  return x;
}

function quizRules(cif: CIF, courses: CIF[], topics: string[], count: number): QuizQuestion[] {
  const seed = Date.now() % 10000;
  const unitOf = (t: string) => cif.units.find((u) => u.topics.includes(t));
  const out: QuizQuestion[] = [];
  const pool = shuffle(topics.filter(unitOf), seed);
  const otherTopics = courses.filter((c) => c.code !== cif.code && c.department === cif.department).flatMap((c) => c.units.flatMap((u) => u.topics));
  for (let i = 0; out.length < count && i < pool.length * 3; i++) {
    const t = pool[i % pool.length];
    const u = unitOf(t)!;
    const kind = (i + Math.floor(i / pool.length)) % 3;
    if (kind === 0 && cif.units.length >= 2) {
      const opts = shuffle([u.title, ...shuffle(cif.units.filter((x) => x !== u).map((x) => x.title), seed + i).slice(0, 3)], seed + i * 7);
      out.push({ question: `In ${cif.code}, which unit teaches "${t}"?`, options: opts, correct: opts.indexOf(u.title), explain: `${t} is part of ${u.title}, alongside ${u.topics.filter((x) => x !== t).slice(0, 3).join(", ")}.`, topic: t });
    } else if (kind === 1) {
      const wrong = shuffle(cif.units.filter((x) => x !== u).flatMap((x) => x.topics), seed + i).slice(0, 3);
      if (wrong.length < 3) continue;
      const opts = shuffle([t, ...wrong], seed + i * 11);
      out.push({ question: `Which of these is taught together with ${u.topics.find((x) => x !== t) ?? u.title} in "${u.title}"?`, options: opts, correct: opts.indexOf(t), explain: `${u.title} covers ${u.topics.join(", ")}.`, topic: t });
    } else {
      const wrong = shuffle(otherTopics.filter((x) => !cif.units.some((uu) => uu.topics.includes(x))), seed + i).slice(0, 3);
      if (wrong.length < 3) continue;
      const opts = shuffle([t, ...wrong], seed + i * 13);
      out.push({ question: `Which of these topics is part of ${cif.title}?`, options: opts, correct: opts.indexOf(t), explain: `${t} is in ${u.title}. The others belong to other ${cif.department} courses.`, topic: t });
    }
  }
  return out;
}
