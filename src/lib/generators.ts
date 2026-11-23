// Shapes shared by the teaching studio, the placement assistant and their API routes.

export const BLOOMS = ["Remember", "Understand", "Apply", "Analyze", "Evaluate", "Create"] as const;
export type BloomLevel = (typeof BLOOMS)[number];
export const QTYPES = ["MCQ", "Short answer", "Long answer", "Numerical", "Viva"] as const;
export type QType = (typeof QTYPES)[number];
export type Difficulty = "Easy" | "Medium" | "Hard";

/** A faculty member's writing and teaching style, applied to everything generated. */
export interface TeachingSkill {
  id: string;
  name: string;
  writing: string; // how questions should read
  teaching: string; // how the faculty teaches: examples, real-world framing, etc.
  samples: string; // a few questions they have written before
  createdAt: number;
}

export interface QuestionRequest {
  courseCode: string;
  topics: string[];
  blooms: BloomLevel[];
  types: QType[];
  count: number;
  difficulty: Difficulty | "Mixed";
  purpose: string; // e.g. "In-class quiz", "Tutorial sheet"
  skill?: Pick<TeachingSkill, "name" | "writing" | "teaching" | "samples">;
}

export interface GeneratedQuestion {
  type: QType;
  question: string;
  options: string[]; // MCQ only, else empty
  answer: string; // key or marking points
  bloom: BloomLevel;
  difficulty: Difficulty;
  topic: string;
  outcome: string; // CO id or ""
  marks: number;
  teaching_note: string; // how to use it in class
}

export interface QuestionResponse { questions: GeneratedQuestion[]; source: "claude" | "rules"; course: string; warnings: string[] }

// ---- placement ----
export interface PlacementDrive {
  id: string;
  company: string;
  role: string;
  year: string;
  questions: string; // pasted OA / interview questions, one per line
  notes: string;
  createdAt: number;
}

export interface PlacementRequest {
  role: string;
  company: string;
  jd: string;
  resumes: { name: string; text: string }[];
  previous: Pick<PlacementDrive, "company" | "role" | "year" | "questions">[];
  perStudent: number;
}

export const PCATS = ["Aptitude", "Coding", "CS fundamentals", "Resume deep-dive", "Role / JD", "HR"] as const;
export type PlacementCategory = (typeof PCATS)[number];

export interface PlacementQuestion {
  category: PlacementCategory;
  question: string;
  difficulty: Difficulty;
  why: string; // why this student gets this question
  based_on: string; // e.g. "Amazon 2025 OA, Q3" or "JD: REST APIs"
}

export interface StudentPlan {
  student: string;
  matched_skills: string[];
  gaps: string[];
  focus: string; // one-line advice
  questions: PlacementQuestion[];
}

export interface PlacementResponse { students: StudentPlan[]; source: "claude" | "rules"; warnings: string[] }
