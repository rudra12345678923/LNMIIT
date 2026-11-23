import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { MODEL } from "@/server/okf/parse-cif";
import { hasClaude } from "@/server/claude";
import { loadKnowledge } from "@/server/knowledge";
import { BLOOMS, QTYPES, type BloomLevel } from "@/lib/generators";
import type { CIF } from "@/lib/types";
import type { Difficulty, GeneratedQuestion, QType, QuestionRequest, QuestionResponse } from "@/lib/generators";

// Question generation for the teaching studio. The syllabus (units, topics,
// course outcomes) comes from the course's CIF in the knowledge graph, and
// the faculty member's teaching skill sets the voice.

const Out = z.object({
  questions: z.array(z.object({
    type: z.enum(QTYPES),
    question: z.string(),
    options: z.array(z.string()).describe("Exactly 4 options for MCQ, empty for other types"),
    answer: z.string().describe("MCQ: the correct option and one line why. Others: model answer or marking points"),
    bloom: z.enum(BLOOMS),
    difficulty: z.enum(["Easy", "Medium", "Hard"]),
    topic: z.string().describe("The syllabus topic it tests, as written in the request"),
    outcome: z.string().describe("Course outcome id it maps to, e.g. CO2, or empty"),
    marks: z.number().int(),
    teaching_note: z.string().describe("One sentence for the teacher: when or how to use it in class"),
  })),
});

export async function generateQuestions(req: QuestionRequest): Promise<QuestionResponse> {
  const { courses } = await loadKnowledge();
  const cif = courses.find((c) => c.code.toLowerCase() === req.courseCode.toLowerCase());
  if (!cif) return { questions: [], source: "rules", course: req.courseCode, warnings: ["That course is not in the knowledge graph."] };
  const count = Math.max(1, Math.min(30, req.count || 5));
  const topics = req.topics.length ? req.topics : cif.units.flatMap((u) => u.topics).slice(0, 6);
  const blooms = req.blooms.length ? req.blooms : (["Understand", "Apply"] as BloomLevel[]);
  const types = req.types.length ? req.types : (["Short answer"] as QType[]);
  const r = { ...req, count, topics, blooms, types };
  if (hasClaude()) {
    try {
      return await withClaude(cif, r);
    } catch (e) {
      console.error("teaching: Claude failed, using templates", e);
      const out = withRules(cif, r);
      out.warnings.push("Claude was unavailable, so these come from templates.");
      return out;
    }
  }
  return withRules(cif, r);
}

async function withClaude(cif: CIF, r: QuestionRequest): Promise<QuestionResponse> {
  const client = new Anthropic();
  const syllabus = cif.units.map((u, i) => `Unit ${i + 1}: ${u.title}\n  ${u.topics.join("; ")}`).join("\n");
  const outcomes = cif.outcomes.map((o) => `${o.id} (${o.bloom}): ${o.text}`).join("\n");
  const skill = r.skill
    ? `\n<teaching_skill name="${r.skill.name}">\nHow this teacher writes questions:\n${r.skill.writing}\n\nHow this teacher teaches:\n${r.skill.teaching}\n${r.skill.samples ? `\nQuestions this teacher has written before (match their voice and format, do not copy them):\n${r.skill.samples}` : ""}\n</teaching_skill>`
    : "";
  const system = `You write questions for faculty at LNMIIT Jaipur, an engineering institute. Questions must be answerable from the course syllabus below, at the Bloom level asked, in clear Indian-English academic style. Each question tests one named topic. Vary the question shapes; avoid trivia and avoid questions that only ask for a definition unless the level is Remember.${skill ? " Follow the teacher's skill closely: their wording, format, use of examples and marking style." : ""}`;
  const user = `<course code="${cif.code}" title="${cif.title}">\n${syllabus}\n\nCourse outcomes:\n${outcomes || "(none listed)"}\n</course>${skill}

Write ${r.count} questions for: ${r.purpose || "class use"}.
Topics: ${r.topics.join("; ")}
Bloom levels to cover: ${r.blooms.join(", ")}
Question types to use: ${r.types.join(", ")}
Difficulty: ${r.difficulty === "Mixed" ? "a mix of Easy, Medium and Hard" : r.difficulty}
Spread the questions across the topics, levels and types. Marks: MCQ 1, short 2 to 3, numerical 3 to 5, long 5 to 10, viva 0.`;
  const res = await client.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    system,
    messages: [{ role: "user", content: user }],
    output_config: { format: zodOutputFormat(Out) },
  });
  if (res.stop_reason === "refusal" || !res.parsed_output) throw new Error("No structured output");
  const questions = res.parsed_output.questions.map((q) => ({ ...q, options: q.type === "MCQ" ? q.options : [] }));
  return { questions, source: "claude", course: `${cif.code} ${cif.title}`, warnings: [] };
}

// ---- template fallback, so the studio works without an API key ----
const STEMS: Record<BloomLevel, string[]> = {
  Remember: ["Define {t}.", "List the key terms associated with {t}.", "State the main purpose of {t}."],
  Understand: ["Explain {t} in your own words with a suitable example.", "Describe how {t} works and why it is needed.", "Summarise the idea behind {t}."],
  Apply: ["Apply {t} to a small example of your choice and show each step.", "Using {t}, solve a problem from {u} and explain your working.", "Show how {t} would be used in a real system you know."],
  Analyze: ["Compare {t} with a related approach from {u}. When is each preferred?", "Identify the weaknesses of {t} and their causes.", "Break {t} into its parts and explain how they interact."],
  Evaluate: ["Critically evaluate {t} for a large-scale project. Justify your answer.", "Is {t} always the right choice? Argue for and against.", "Judge which variant of {t} suits a resource-constrained setting and why."],
  Create: ["Design a solution that uses {t} for a campus problem at LNMIIT.", "Propose an improvement to {t} and outline how you would test it.", "Create a worked example that teaches {t} to a junior."],
};
const MARKS: Record<QType, number> = { MCQ: 1, "Short answer": 3, "Long answer": 8, Numerical: 5, Viva: 0 };

function withRules(cif: CIF, r: QuestionRequest): QuestionResponse {
  const unitOf = (t: string) => cif.units.find((u) => u.topics.includes(t))?.title ?? cif.title;
  const coFor = (b: BloomLevel) => cif.outcomes.find((o) => o.bloom === b)?.id ?? cif.outcomes[0]?.id ?? "";
  const diffs: Difficulty[] = ["Easy", "Medium", "Hard"];
  const questions: GeneratedQuestion[] = [];
  for (let i = 0; i < r.count; i++) {
    const t = r.topics[i % r.topics.length];
    const b = r.blooms[i % r.blooms.length];
    const type = r.types[i % r.types.length];
    const u = unitOf(t);
    const stem = STEMS[b][Math.floor(i / r.topics.length) % 3].replace("{t}", t).replace("{u}", u);
    const mcq = type === "MCQ";
    questions.push({
      type,
      question: mcq ? `Which of the following best describes ${t}?` : type === "Viva" ? `In one minute: ${stem.charAt(0).toLowerCase()}${stem.slice(1)}` : type === "Numerical" ? `${stem} Use concrete values.` : stem,
      options: mcq ? [`The standard definition of ${t} as covered in ${u}`, `A technique unrelated to ${u}`, `A special case that only applies to hardware`, `None of the above`] : [],
      answer: mcq ? "Option A. Use the class definition for the exact wording." : `Marking points: correct statement of ${t}; a relevant example; link to ${u}.`,
      bloom: b,
      difficulty: r.difficulty === "Mixed" ? diffs[i % 3] : r.difficulty,
      topic: t,
      outcome: coFor(b),
      marks: MARKS[type],
      teaching_note: b === "Remember" || b === "Understand" ? "Good as a warm-up at the start of class." : "Use after the topic is taught, as a tutorial or assignment question.",
    });
  }
  return {
    questions,
    source: "rules",
    course: `${cif.code} ${cif.title}`,
    warnings: ["Add ANTHROPIC_API_KEY to .env.local for questions written in your teaching style. These are templates."],
  };
}
