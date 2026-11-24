import type { CIF, CourseOutcome } from "@/lib/types";

// Outcome-based education (OBE) maths used for NBA / NAAC reports.
// Course outcomes (COs) come from each CIF. Faculty map every CO to the
// programme outcomes (POs) on a 0-3 scale, tag every exam question with a CO,
// and enter marks. From that we compute CO attainment (direct from marks,
// indirect from the course exit survey) and PO attainment.

export const POS = [
  { id: "PO1", name: "Engineering knowledge", text: "Apply knowledge of mathematics, science, engineering fundamentals and specialisation to solve complex engineering problems." },
  { id: "PO2", name: "Problem analysis", text: "Identify, formulate, review research literature and analyse complex engineering problems." },
  { id: "PO3", name: "Design of solutions", text: "Design solutions for complex engineering problems and system components that meet specified needs." },
  { id: "PO4", name: "Investigation", text: "Use research-based knowledge, experiments, analysis and interpretation of data to reach valid conclusions." },
  { id: "PO5", name: "Modern tool usage", text: "Create, select and apply appropriate techniques, resources and modern engineering and IT tools." },
  { id: "PO6", name: "Engineer and society", text: "Assess societal, health, safety, legal and cultural issues relevant to professional engineering practice." },
  { id: "PO7", name: "Environment and sustainability", text: "Understand the impact of engineering solutions in societal and environmental contexts and the need for sustainable development." },
  { id: "PO8", name: "Ethics", text: "Apply ethical principles and commit to professional ethics, responsibilities and norms of engineering practice." },
  { id: "PO9", name: "Individual and team work", text: "Function effectively as an individual, and as a member or leader in diverse teams." },
  { id: "PO10", name: "Communication", text: "Communicate effectively: write reports, design documentation, make presentations, give and receive instructions." },
  { id: "PO11", name: "Project management", text: "Apply engineering and management principles to manage projects in multidisciplinary environments." },
  { id: "PO12", name: "Life-long learning", text: "Recognise the need for, and engage in, independent and life-long learning in the context of technological change." },
] as const;

export const PSOS = [
  { id: "PSO1", name: "Core competence", text: "Apply the core concepts of the discipline to analyse, design and build systems." },
  { id: "PSO2", name: "Industry readiness", text: "Use current tools, practices and platforms to deliver solutions that industry and research need." },
] as const;

export const OUTCOME_IDS = [...POS.map((p) => p.id), ...PSOS.map((p) => p.id)];
export type Level = 0 | 1 | 2 | 3;
export type Mapping = Record<string, Record<string, Level>>; // CO -> PO -> level
export type MappingNotes = Record<string, Record<string, string>>; // CO -> PO -> why

export type AssessmentKind = "Quiz" | "Assignment" | "Mid-sem" | "End-sem" | "Lab";
export const ASSESSMENT_KINDS: AssessmentKind[] = ["Quiz", "Assignment", "Mid-sem", "End-sem", "Lab"];

export interface AssessmentQ { id: string; label: string; max: number; co: string }
export interface Assessment {
  id: string;
  classroomId: string;
  name: string;
  kind: AssessmentKind;
  date: string;
  questions: AssessmentQ[];
  /** email -> question id -> marks scored (missing = absent / not entered) */
  marks: Record<string, Record<string, number>>;
}

export interface ObeSettings {
  /** A student "attains" a CO when they score at least this % on its questions. */
  studentTarget: number;
  /** % of students who must attain the CO for level 1, 2 and 3. */
  levels: [number, number, number];
  /** Share of the final CO attainment that comes from marks; the rest from the exit survey. */
  directWeight: number;
  /** The CO attainment level the department aims for. */
  targetLevel: number;
}

export const DEFAULT_SETTINGS: ObeSettings = { studentTarget: 60, levels: [50, 60, 70], directWeight: 80, targetLevel: 2 };

// ---------------- suggested CO-PO mapping (no API key needed) ----------------

const KEYWORDS: Record<string, [RegExp, Level][]> = {
  PO3: [[/\b(design|construct|develop(?!ment)|build|create|implement|architect)/i, 3]],
  PO4: [[/\b(investigat|experiment|analy[sz]|evaluat|assess|interpret|measure)/i, 2]],
  PO5: [[/\b(tool|simulat|programm|coding|implement|lab\b|matlab|python|uml)/i, 2]],
  PO6: [[/\b(societ|safety|legal|health|cultur)/i, 2]],
  PO7: [[/\b(environment|sustain|energy|green)/i, 2]],
  PO8: [[/\b(ethic|professional)/i, 2]],
  PO9: [[/\b(team|group|collaborat|project)/i, 1]],
  PO10: [[/\b(communicat|report|document|present|specification|requirement)/i, 2]],
  PO11: [[/\b(project management|budget|cost|estimat|schedul|risk|manage)/i, 3]],
  PO12: [[/\b(recent|emerging|research|trend|self-stud|independent)/i, 2]],
};

const BLOOM_RANK = { Remember: 1, Understand: 2, Apply: 3, Analyze: 4, Evaluate: 5, Create: 6 } as const;

/** A starting mapping from each CO's wording and Bloom level. Faculty review it. */
export function suggestMapping(cif: CIF): { mapping: Mapping; notes: MappingNotes } {
  const mapping: Mapping = {};
  const notes: MappingNotes = {};
  for (const co of cif.outcomes) {
    const m: Record<string, Level> = {};
    const n: Record<string, string> = {};
    const rank = BLOOM_RANK[co.bloom] ?? 2;
    m.PO1 = rank <= 2 ? 3 : 2;
    n.PO1 = `${co.bloom}-level outcome builds core knowledge`;
    m.PO2 = rank >= 4 ? 3 : rank === 3 ? 2 : 1;
    n.PO2 = rank >= 4 ? `"${co.bloom}" is problem analysis` : rank === 3 ? "Applying concepts to problems" : "Some problem framing";
    for (const [po, rules] of Object.entries(KEYWORDS)) {
      for (const [re, lvl] of rules) {
        const hit = co.text.match(re);
        if (hit) {
          m[po] = Math.max(m[po] ?? 0, lvl) as Level;
          n[po] = `Outcome mentions "${hit[0].toLowerCase()}"`;
        }
      }
    }
    if (rank >= 6 && !m.PO3) { m.PO3 = 2; n.PO3 = "Create-level outcome"; }
    m.PSO1 = rank >= 3 ? 3 : 2;
    n.PSO1 = "Core concept of the discipline";
    if (m.PO5 || m.PO3) { m.PSO2 = 2; n.PSO2 = "Uses practical tools or design"; }
    mapping[co.id] = m;
    notes[co.id] = n;
  }
  return { mapping, notes };
}

// ---------------- attainment ----------------

export interface CoAttainment {
  co: CourseOutcome;
  questions: number;
  students: number; // students with marks on this CO
  attained: number; // students at or above the student target
  pctAttained: number;
  avgScore: number; // average % on this CO's questions
  direct: Level;
  indirect: number | null; // 0-3 from the exit survey
  surveyN: number;
  final: number; // 0-3
  met: boolean;
}

export const levelFor = (pct: number, levels: ObeSettings["levels"]): Level => (pct >= levels[2] ? 3 : pct >= levels[1] ? 2 : pct >= levels[0] ? 1 : 0);

export function coAttainment(cif: CIF, assessments: Assessment[], survey: Record<string, Record<string, number>>, students: string[], s: ObeSettings): CoAttainment[] {
  return cif.outcomes.map((co) => {
    const qs = assessments.flatMap((a) => a.questions.filter((q) => q.co === co.id).map((q) => ({ a, q })));
    let attained = 0, counted = 0, sumPct = 0;
    for (const email of students) {
      let got = 0, max = 0;
      for (const { a, q } of qs) {
        const v = a.marks[email]?.[q.id];
        if (v === undefined || v === null || Number.isNaN(v)) continue;
        got += v; max += q.max;
      }
      if (!max) continue;
      counted++;
      const pct = (got / max) * 100;
      sumPct += pct;
      if (pct >= s.studentTarget) attained++;
    }
    const pctAttained = counted ? (attained / counted) * 100 : 0;
    const direct = counted ? levelFor(pctAttained, s.levels) : 0;
    const ratings = Object.values(survey).map((r) => r[co.id]).filter((v): v is number => typeof v === "number");
    const indirect = ratings.length ? (ratings.reduce((a, b) => a + b, 0) / ratings.length / 5) * 3 : null;
    const w = s.directWeight / 100;
    const final = !counted ? 0 : indirect === null ? direct : direct * w + indirect * (1 - w);
    return { co, questions: qs.length, students: counted, attained, pctAttained, avgScore: counted ? sumPct / counted : 0, direct, indirect, surveyN: ratings.length, final, met: counted > 0 && final >= s.targetLevel };
  });
}

/** PO attainment = Σ(mapping × CO attainment) / Σ mapping, per PO. */
export function poAttainment(mapping: Mapping, cos: CoAttainment[]) {
  return OUTCOME_IDS.map((po) => {
    let num = 0, den = 0;
    for (const c of cos) {
      const m = mapping[c.co.id]?.[po] ?? 0;
      if (!m || !c.students) continue;
      num += m * c.final; den += m;
    }
    return { po, value: den ? num / den : null, weight: den };
  });
}

/** Questions where the class did worst: a good place to start the action plan. */
export function weakQuestions(assessments: Assessment[], students: string[]) {
  return assessments
    .flatMap((a) => a.questions.map((q) => {
      const vals = students.map((e) => a.marks[e]?.[q.id]).filter((v): v is number => typeof v === "number");
      return { a, q, n: vals.length, avg: vals.length ? (vals.reduce((x, y) => x + y, 0) / vals.length / q.max) * 100 : 0 };
    }))
    .filter((x) => x.n)
    .sort((x, y) => x.avg - y.avg);
}

/** Parses pasted marks: one row per student, roll number (or email) first, then one column per question. */
export function parseMarks(text: string, questions: AssessmentQ[], domain = "lnmiit.ac.in") {
  const rows: Record<string, Record<string, number>> = {};
  const bad: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const cells = line.split(/[\t,;]+|\s{2,}/).map((c) => c.trim()).filter((c) => c !== "");
    if (cells.length < 2) continue;
    const id = cells[0].toLowerCase();
    if (!/^[a-z0-9._-]+(@[a-z0-9.-]+)?$/.test(id) || /^(roll|name|student|email)/.test(id)) continue;
    const email = id.includes("@") ? id : `${id}@${domain}`;
    const vals = cells.slice(1);
    const m: Record<string, number> = {};
    questions.forEach((q, i) => {
      const v = Number(vals[i]);
      if (vals[i] !== undefined && vals[i] !== "" && !Number.isNaN(v)) m[q.id] = Math.max(0, Math.min(q.max, v));
    });
    if (Object.keys(m).length) rows[email] = m;
    else bad.push(cells[0]);
  }
  return { rows, bad };
}
