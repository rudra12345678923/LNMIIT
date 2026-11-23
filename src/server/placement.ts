import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { MODEL } from "@/server/okf/parse-cif";
import { hasClaude } from "@/server/claude";
import { PCATS, type Difficulty, type PlacementQuestion, type PlacementRequest, type PlacementResponse, type StudentPlan } from "@/lib/generators";

// Placement assistant: for each student, questions that match the job
// description and their resume, modelled on what companies asked before.

const Out = z.object({
  students: z.array(z.object({
    student: z.string().describe("The resume's name exactly as given"),
    matched_skills: z.array(z.string()).describe("Skills from the JD this student shows evidence of"),
    gaps: z.array(z.string()).describe("Skills the JD asks for that the resume does not show"),
    focus: z.string().describe("One sentence of advice for this student's preparation"),
    questions: z.array(z.object({
      category: z.enum(PCATS),
      question: z.string().describe("The full question. Coding questions include input/output format and constraints"),
      difficulty: z.enum(["Easy", "Medium", "Hard"]),
      why: z.string().describe("Why this student gets this question, citing the resume or JD"),
      based_on: z.string().describe("The previous drive question it is modelled on (company, year), or 'JD' / 'Resume'"),
    })),
  })),
});

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}\n[...cut]` : s);

export async function generatePlacement(req: PlacementRequest): Promise<PlacementResponse> {
  const per = Math.max(3, Math.min(15, req.perStudent || 8));
  const resumes = req.resumes.filter((r) => r.text.trim()).slice(0, 10);
  const r = { ...req, perStudent: per, resumes: resumes.length ? resumes : [{ name: "General practice set", text: "" }] };
  if (hasClaude()) {
    try {
      return await withClaude(r);
    } catch (e) {
      console.error("placement: Claude failed, using rules", e);
      const out = withRules(r);
      out.warnings.push("Claude was unavailable, so these come from keyword matching.");
      return out;
    }
  }
  return withRules(r);
}

async function withClaude(r: PlacementRequest): Promise<PlacementResponse> {
  const client = new Anthropic();
  const prev = r.previous.length
    ? r.previous.map((p) => `<drive company="${p.company}" role="${p.role}" year="${p.year}">\n${clip(p.questions, 6000)}\n</drive>`).join("\n")
    : "(no previous drives attached)";
  const resumes = r.resumes.map((s) => `<resume name="${s.name}">\n${clip(s.text, 8000) || "(no resume: write a general set for the role)"}\n</resume>`).join("\n");
  const system = `You are the placement-preparation assistant for the training and placement cell at LNMIIT Jaipur. Faculty use you to prepare students for a company's online assessment (OA) and interviews. Model the new questions on the style, topics and difficulty of the previous drive questions, but never repeat them word for word. Tailor each student's set to their resume and to the JD: probe what they claim, and practise what the JD needs that they lack. Keep questions realistic for Indian campus placements.`;
  const user = `Role: ${r.role}${r.company ? `\nCompany: ${r.company}` : ""}

<job_description>
${clip(r.jd, 8000) || "(not given: infer from the role)"}
</job_description>

<previous_drives>
${prev}
</previous_drives>

${resumes}

For each resume, write ${r.perStudent} questions spread across categories (${PCATS.join(", ")}), weighted towards what the previous OAs emphasise. Return one entry per resume, in the same order.`;
  const stream = client.messages.stream({
    model: MODEL,
    max_tokens: 32000,
    system,
    messages: [{ role: "user", content: user }],
    output_config: { format: zodOutputFormat(Out) },
  });
  const msg = await stream.finalMessage();
  if (msg.stop_reason === "refusal") throw new Error("Refused");
  const text = msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  const parsed = Out.parse(JSON.parse(text));
  return { students: parsed.students, source: "claude", warnings: [] };
}

// ---- keyword fallback ----
const SKILLS = [
  "c++", "java", "python", "javascript", "typescript", "react", "node", "sql", "mongodb", "dbms", "operating systems", "computer networks",
  "oops", "data structures", "algorithms", "dynamic programming", "graphs", "trees", "machine learning", "deep learning", "django", "flask",
  "spring", "rest", "api", "docker", "kubernetes", "aws", "git", "linux", "system design", "html", "css", "next.js", "tensorflow", "pytorch",
  "embedded", "verilog", "matlab", "android", "kotlin", "go", "redis", "microservices",
];
const has = (text: string, s: string) => new RegExp(`(^|[^a-z+#.])${s.replace(/[.+]/g, "\\$&")}($|[^a-z+#])`, "i").test(text);
const CATEGORY_HINTS: [RegExp, (typeof PCATS)[number]][] = [
  [/array|string|tree|graph|linked|stack|queue|sort|dp|dynamic|substring|subarray|matrix|code|implement|function/i, "Coding"],
  [/probab|percent|ratio|train|speed|profit|ages|clock|series|average|work and time/i, "Aptitude"],
  [/os|process|thread|deadlock|dbms|sql|normal|index|tcp|network|oops|inherit|polymorph|cache|memory/i, "CS fundamentals"],
  [/yourself|strength|weakness|why|team|conflict|relocat/i, "HR"],
];
const catOf = (q: string) => CATEGORY_HINTS.find(([re]) => re.test(q))?.[1] ?? "CS fundamentals";

function withRules(r: PlacementRequest): PlacementResponse {
  const jdSkills = SKILLS.filter((s) => has(r.jd + " " + r.role, s));
  const pool = r.previous.flatMap((p) =>
    p.questions.split(/\n+/).map((q) => q.replace(/^\s*(q?\d+[.):]|[-*•])\s*/i, "").trim()).filter((q) => q.length > 12).map((q) => ({ q, src: `${p.company} ${p.year}`.trim() })),
  );
  const students: StudentPlan[] = r.resumes.map((s, si) => {
    const mine = SKILLS.filter((k) => has(s.text, k));
    const matched = jdSkills.filter((k) => mine.includes(k));
    const gaps = jdSkills.filter((k) => !mine.includes(k));
    const qs: PlacementQuestion[] = [];
    const diff: Difficulty[] = ["Easy", "Medium", "Hard"];
    // 1. previous questions that touch this student's skills or the JD, else any
    const scored = pool
      .map((p, i) => ({ ...p, score: [...mine, ...jdSkills].filter((k) => has(p.q, k)).length + ((i + si) % 3) * 0.01 }))
      .sort((a, b) => b.score - a.score);
    for (const p of scored.slice(0, Math.ceil(r.perStudent / 2)))
      qs.push({ category: catOf(p.q), question: p.q, difficulty: diff[qs.length % 3], why: p.score >= 1 ? "Matches skills on the resume or in the JD." : "Asked in a previous drive for this role.", based_on: p.src || "Previous drive" });
    // 2. resume deep-dives
    const projects = s.text.split(/\n/).filter((l) => /project|built|developed|implemented|intern/i.test(l)).slice(0, 2);
    for (const p of projects)
      qs.push({ category: "Resume deep-dive", question: `Walk me through this from your resume: "${p.trim().slice(0, 120)}". What was hardest, and what would you change?`, difficulty: "Medium", why: "Interviewers probe claimed projects.", based_on: "Resume" });
    // 3. gaps from the JD
    for (const g of gaps.slice(0, 2))
      qs.push({ category: "Role / JD", question: `The role needs ${g}. Explain a core concept of ${g} and how you would use it in this job.`, difficulty: "Medium", why: `${g} is in the JD but not on the resume.`, based_on: "JD" });
    qs.push({ category: "HR", question: `Why do you want to work as a ${r.role}${r.company ? ` at ${r.company}` : ""}?`, difficulty: "Easy", why: "Asked in almost every HR round.", based_on: "Common" });
    return {
      student: s.name,
      matched_skills: matched,
      gaps,
      focus: gaps.length ? `Close the gaps in ${gaps.slice(0, 3).join(", ")} before the OA.` : "Skills line up with the JD; practise timed coding rounds.",
      questions: qs.slice(0, r.perStudent),
    };
  });
  return { students, source: "rules", warnings: ["Add ANTHROPIC_API_KEY to .env.local for tailored questions. These come from keyword matching."] };
}
