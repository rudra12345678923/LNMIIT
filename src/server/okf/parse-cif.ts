import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { DEPARTMENTS, type CIF, type Department } from "@/lib/types";

// Turns an uploaded CIF file (PDF, DOCX, TXT/MD) into the structured `CIF`.
// With ANTHROPIC_API_KEY set, Claude reads the file (PDFs are sent as-is, so
// tables and layout survive). Without a key, a rule-based parser does its
// best and marks the course "Needs review".

export const MODEL = "claude-opus-5-5";

const Extraction = z.object({
  is_cif: z.boolean().describe("true only if this document is a Course Information Form / course syllabus for a single course"),
  code: z.string().describe("Course code exactly as printed, without spaces, e.g. CSE3021"),
  title: z.string(),
  short_names: z.array(z.string()).describe("Short names students type, lowercase, e.g. os, dbms, dsa"),
  department: z.enum(Object.keys(DEPARTMENTS) as [Department, ...Department[]]),
  semester: z.number().int().describe("Semester number; 0 if not stated"),
  course_type: z.enum(["Core", "Elective", "Lab", "Open Elective"]),
  credits: z.object({ L: z.number(), T: z.number(), P: z.number(), C: z.number() }),
  instructor: z.string().describe("Instructor or coordinator names; 'To be updated' if absent"),
  prerequisites: z.array(z.string()).describe("Prerequisite course titles (not codes) when the title is known"),
  description: z.string().describe("Course description / rationale paragraph"),
  objectives: z.array(z.string()),
  outcomes: z.array(z.object({
    id: z.string().describe("CO1, CO2, ..."),
    text: z.string(),
    bloom: z.enum(["Remember", "Understand", "Apply", "Analyze", "Evaluate", "Create"]).describe("Bloom level stated, or inferred from the verb"),
  })),
  units: z.array(z.object({
    title: z.string(),
    hours: z.number().describe("Contact hours; 0 if not stated"),
    topics: z.array(z.string()).describe("Individual topics, split on commas and semicolons, each a short noun phrase. Use the standard textbook name (e.g. 'Dynamic programming', 'Deadlocks') so the same topic in different courses gets the same name"),
  })),
  lab_component: z.array(z.string()),
  textbooks: z.array(z.string()).describe("Full citations: 'Authors, Title, edition, Publisher.'"),
  references: z.array(z.string()).describe("Reference books, same citation format"),
  evaluation: z.array(z.object({ component: z.string(), weight: z.number().describe("Percentage") })),
  academic_year: z.string().describe("e.g. 2026-27; empty if absent"),
});

export interface ParseResult {
  isCif: boolean;
  cif?: CIF;
  extractor: "claude" | "rules";
  warnings: string[];
}

const today = () => new Date().toISOString().slice(0, 10);

export async function fileToText(bytes: Uint8Array, filename: string): Promise<string> {
  const ext = filename.toLowerCase().split(".").pop();
  if (ext === "pdf") {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    const { text } = await extractText(pdf, { mergePages: true });
    return text;
  }
  if (ext === "docx") {
    const mammoth = await import("mammoth");
    const { value } = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
    return value;
  }
  return new TextDecoder().decode(bytes);
}

export async function parseCif(bytes: Uint8Array, filename: string): Promise<ParseResult> {
  const useClaude = !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
  if (useClaude) return parseWithClaude(bytes, filename);
  return parseWithRules(await fileToText(bytes, filename));
}

async function parseWithClaude(bytes: Uint8Array, filename: string): Promise<ParseResult> {
  const client = new Anthropic();
  const isPdf = filename.toLowerCase().endsWith(".pdf");
  const doc: Anthropic.ContentBlockParam = isPdf
    ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: Buffer.from(bytes).toString("base64") }, title: filename }
    : { type: "text", text: `<document name="${filename}">\n${await fileToText(bytes, filename)}\n</document>` };

  const response = await client.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    system:
      "You extract Course Information Forms (CIFs) of The LNM Institute of Information Technology (LNMIIT) into structured data for a knowledge graph. " +
      "Copy wording from the document; do not invent content. When a field is absent use an empty list, 0 or an empty string as the schema describes.",
    messages: [{ role: "user", content: [doc, { type: "text", text: "Extract this document. If it is not a CIF, set is_cif to false and leave the other fields empty." }] }],
    output_config: { format: zodOutputFormat(Extraction) },
  });

  if (response.stop_reason === "refusal") return { isCif: false, extractor: "claude", warnings: ["The model declined to read this file."] };
  const x = response.parsed_output;
  if (!x) return { isCif: false, extractor: "claude", warnings: ["Could not read structured data from the model's answer."] };
  if (!x.is_cif || !x.code) return { isCif: false, extractor: "claude", warnings: [] };

  const warnings: string[] = [];
  if (!x.units.length) warnings.push("No syllabus units found.");
  if (!x.outcomes.length) warnings.push("No course outcomes found.");
  return {
    isCif: true,
    extractor: "claude",
    warnings,
    cif: {
      code: x.code.replace(/\s+/g, "").toUpperCase(),
      title: x.title,
      aliases: [...new Set(x.short_names.map((s) => s.toLowerCase()))],
      department: x.department,
      semester: x.semester,
      type: x.course_type,
      credits: x.credits,
      instructor: x.instructor || "To be updated",
      prerequisites: x.prerequisites,
      description: x.description,
      objectives: x.objectives,
      outcomes: x.outcomes,
      units: x.units,
      labComponent: x.lab_component.length ? x.lab_component : undefined,
      textbooks: x.textbooks,
      references: x.references,
      evaluation: x.evaluation,
      academicYear: x.academic_year,
      lastUpdated: today(),
      status: warnings.length ? "Needs review" : "Published",
    },
  };
}

// ---------- Rule-based fallback (no API key) ----------

const CODE_RE = /\b([A-Z]{2,4})\s?-?(\d{3,4}[A-Z]?)\b/;

export function looksLikeCif(text: string) {
  return /course\s+information\s+form|\bCIF\b|course\s+outcomes?|\bsyllabus\b|course\s+code/i.test(text) && CODE_RE.test(text);
}

function field(text: string, ...labels: string[]) {
  for (const l of labels) {
    const m = text.match(new RegExp(`${l}\\s*[:\\-–]\\s*(.+)`, "i"));
    if (m) return m[1].trim();
  }
  return "";
}

function listAfter(text: string, heading: RegExp, stop: RegExp) {
  const start = text.search(heading);
  if (start < 0) return [];
  const rest = text.slice(start).split("\n").slice(1);
  const out: string[] = [];
  for (const line of rest) {
    if (stop.test(line)) break;
    const t = line.replace(/^\s*(?:[-*•●▪]|\d+[.)]|[a-z][.)])\s*/, "").trim();
    if (t) out.push(t);
  }
  return out;
}

const SECTION_STOP = /^\s*(course\s+outcomes?|objectives?|syllabus|course\s+content|text\s*books?|reference|evaluation|assessment|lab|prerequisite|unit|module)\b/i;

export function parseWithRules(text: string): ParseResult {
  const t = text.replace(/\r/g, "");
  if (!looksLikeCif(t)) return { isCif: false, extractor: "rules", warnings: [] };
  const warnings = ["Read without AI (no ANTHROPIC_API_KEY). Please review the extracted fields."];

  const codeLine = field(t, "course\\s+code", "code");
  const cm = (codeLine || t).match(CODE_RE)!;
  const code = `${cm[1]}${cm[2]}`.toUpperCase();
  const dept = (Object.keys(DEPARTMENTS) as Department[]).find((d) => d === cm[1]) ?? "CSE";
  const title = field(t, "course\\s+(?:title|name)", "title", "subject") || code;

  const ltpc = t.match(/L\s*-?\s*T\s*-?\s*P\s*(?:-?\s*C)?\s*[:\-–]?\s*(\d)\s*-\s*(\d)\s*-\s*(\d)(?:\s*-\s*(\d))?/i);
  const credits = ltpc
    ? { L: +ltpc[1], T: +ltpc[2], P: +ltpc[3], C: +(ltpc[4] ?? +ltpc[1] + +ltpc[2] + Math.round(+ltpc[3] / 2)) }
    : { L: 0, T: 0, P: 0, C: Number(field(t, "credits?").match(/\d+/)?.[0] ?? 0) };

  const outcomes = [...t.matchAll(/\bCO\s?(\d+)\s*[:.)\-–]\s*(.+)/g)].map((m) => ({
    id: `CO${m[1]}`,
    text: m[2].trim(),
    bloom: bloomOf(m[2]),
  }));

  const units: CIF["units"] = [];
  const unitRe = /^\s*(?:unit|module)\s*[-–]?\s*([IVX\d]+)\s*[:.\-–]?\s*(.*)$/gim;
  const marks = [...t.matchAll(unitRe)];
  marks.forEach((m, i) => {
    const end = marks[i + 1]?.index ?? t.slice(m.index!).search(/\n\s*(text\s*books?|references?|evaluation|assessment)\b/i) + m.index!;
    const block = t.slice(m.index! + m[0].length, end > m.index! ? end : undefined);
    const hours = Number((m[2] + block).match(/(\d+)\s*(?:hours|hrs|lectures|L)\b/i)?.[1] ?? 0);
    const [titlePart, ...restTitle] = m[2].split(/[:\-–]/);
    const topics = (restTitle.join(" ") + " " + block)
      .replace(/\(\s*\d+\s*(?:hours|hrs|lectures|L)\s*\)/gi, "")
      .split(/[,;.\n]/).map((s) => s.trim()).filter((s) => s.length > 2 && s.length < 90);
    units.push({ title: titlePart.replace(/\(\s*\d+\s*(?:hours|hrs|lectures|L)\s*\)/i, "").trim() || `Unit ${m[1]}`, hours, topics });
  });

  const textbooks = listAfter(t, /^\s*text\s*books?\b/im, /^\s*(reference|evaluation|assessment)/i);
  const references = listAfter(t, /^\s*reference(?:\s*books?|s)?\b/im, /^\s*(evaluation|assessment|text\s*books?)/i);
  const evaluation = [...t.matchAll(/^\s*([A-Za-z][A-Za-z \-/]{2,40}?)\s*[:\-–]?\s*(\d{1,2})\s*%/gm)].map((m) => ({ component: m[1].trim(), weight: +m[2] }));
  const objectives = listAfter(t, /^\s*(?:course\s+)?objectives?\b/im, SECTION_STOP);
  const description = field(t, "course\\s+description", "description", "rationale") || objectives[0] || "";
  const prerequisites = field(t, "pre-?requisites?").split(/[,;]/).map((s) => s.trim()).filter((s) => s && !/^(nil|none|na|n\/a|-)$/i.test(s));

  return {
    isCif: true,
    extractor: "rules",
    warnings,
    cif: {
      code, title, aliases: [], department: dept,
      semester: Number(field(t, "semester").match(/\d+/)?.[0] ?? 0),
      type: /elective/i.test(field(t, "course\\s+type", "type", "category")) ? "Elective" : "Core",
      credits,
      instructor: field(t, "instructor", "faculty", "course\\s+coordinator") || "To be updated",
      prerequisites, description, objectives, outcomes, units,
      textbooks, references, evaluation,
      academicYear: t.match(/\b(20\d{2}\s*[-–]\s*\d{2,4})\b/)?.[1].replace(/\s/g, "") ?? "",
      lastUpdated: today(),
      status: "Needs review",
    },
  };
}

function bloomOf(s: string): CIF["outcomes"][number]["bloom"] {
  const v = s.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  if (/^(design|create|develop|build|construct|formulate|propose)/.test(v)) return "Create";
  if (/^(evaluate|justify|assess|critique|select|compare)/.test(v)) return "Evaluate";
  if (/^(analy|examine|differentiate|investigate)/.test(v)) return "Analyze";
  if (/^(apply|implement|solve|use|compute|demonstrate)/.test(v)) return "Apply";
  if (/^(define|list|recall|state|name|identify)/.test(v)) return "Remember";
  return "Understand";
}
