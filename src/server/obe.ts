import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { MODEL } from "@/server/okf/parse-cif";
import { hasClaude } from "@/server/claude";
import { loadKnowledge } from "@/server/knowledge";
import { OUTCOME_IDS, POS, PSOS, suggestMapping, type Level, type Mapping, type MappingNotes } from "@/lib/obe";

// CO-PO mapping suggestion. With an API key Claude reads the CIF and justifies
// each cell; otherwise the rule-based suggestion from lib/obe is used.

const Out = z.object({
  rows: z.array(z.object({
    co: z.string(),
    cells: z.array(z.object({
      outcome: z.enum(OUTCOME_IDS as [string, ...string[]]),
      level: z.number().int().describe("1 = slight, 2 = moderate, 3 = substantial. Leave out unrelated outcomes."),
      why: z.string().describe("One short clause, e.g. 'designing modules from an SRS'"),
    })),
  })),
});

export interface MappingResponse { mapping: Mapping; notes: MappingNotes; source: "claude" | "rules"; warnings: string[] }

export async function mapCourse(code: string): Promise<MappingResponse> {
  const { courses } = await loadKnowledge();
  const cif = courses.find((c) => c.code.toLowerCase() === code.toLowerCase());
  if (!cif) throw new Error("That course is not in the knowledge graph");
  if (!cif.outcomes.length) return { mapping: {}, notes: {}, source: "rules", warnings: ["This CIF lists no course outcomes."] };
  if (!hasClaude()) return { ...suggestMapping(cif), source: "rules", warnings: ["Suggested from each outcome's wording and Bloom level. Add ANTHROPIC_API_KEY for a mapping with reasons from the full syllabus."] };
  try {
    const client = new Anthropic();
    const outcomes = [...POS, ...PSOS].map((p) => `${p.id} ${p.name}: ${p.text}`).join("\n");
    const syllabus = cif.units.map((u, i) => `Unit ${i + 1} ${u.title}: ${u.topics.join("; ")}`).join("\n");
    const res = await client.messages.parse({
      model: MODEL,
      max_tokens: 8000,
      system: "You help an Indian engineering institute prepare NBA accreditation files. Map each course outcome to programme outcomes the way an experienced NBA evaluator would: conservative, justified by what the course actually teaches and assesses. Most COs map to 3 to 6 outcomes. Do not map PO6, PO7 or PO8 unless the syllabus really covers them.",
      messages: [{ role: "user", content: `<course code="${cif.code}" title="${cif.title}" type="${cif.type}">\n${cif.description}\n\nSyllabus:\n${syllabus}\n\nCourse outcomes:\n${cif.outcomes.map((o) => `${o.id} (${o.bloom}): ${o.text}`).join("\n")}\n\nEvaluation: ${cif.evaluation.map((e) => `${e.component} ${e.weight}%`).join(", ")}\n</course>\n\n<programme_outcomes>\n${outcomes}\n</programme_outcomes>\n\nGive the CO-PO/PSO mapping.` }],
      output_config: { format: zodOutputFormat(Out) },
    });
    if (!res.parsed_output) throw new Error("No structured output");
    const mapping: Mapping = {};
    const notes: MappingNotes = {};
    for (const r of res.parsed_output.rows) {
      if (!cif.outcomes.some((o) => o.id === r.co)) continue;
      mapping[r.co] = {}; notes[r.co] = {};
      for (const c of r.cells) {
        const lvl = Math.max(0, Math.min(3, Math.round(c.level))) as Level;
        if (!lvl) continue;
        mapping[r.co][c.outcome] = lvl;
        notes[r.co][c.outcome] = c.why;
      }
    }
    return { mapping, notes, source: "claude", warnings: [] };
  } catch (e) {
    console.error("obe: Claude failed, using rules", e);
    return { ...suggestMapping(cif), source: "rules", warnings: ["Claude was unavailable, so this mapping comes from the outcome wording."] };
  }
}
