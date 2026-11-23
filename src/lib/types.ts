// Core domain types. Keep these stable: the chat engine, course browser and
// (later) a real backend all speak in terms of these shapes.

export type Department = "CSE" | "CCE" | "ECE" | "MME" | "MTH" | "PHY" | "HSS";

export const DEPARTMENTS: Record<Department, string> = {
  CSE: "Computer Science & Engineering",
  CCE: "Communication & Computer Engineering",
  ECE: "Electronics & Communication Engineering",
  MME: "Mechanical-Mechatronics Engineering",
  MTH: "Mathematics",
  PHY: "Physics",
  HSS: "Humanities & Social Sciences",
};

export type CourseType = "Core" | "Elective" | "Lab" | "Open Elective";

export type Bloom = "Remember" | "Understand" | "Apply" | "Analyze" | "Evaluate" | "Create";

export interface CourseOutcome {
  id: string; // e.g. CO1
  text: string;
  bloom: Bloom;
}

export interface SyllabusUnit {
  title: string;
  hours: number;
  topics: string[];
}

export interface EvaluationComponent {
  component: string;
  weight: number; // percentage
}

export interface CIF {
  code: string;
  title: string;
  aliases: string[]; // short names people type in chat: "dsa", "os", ...
  department: Department;
  semester: number;
  type: CourseType;
  credits: { L: number; T: number; P: number; C: number };
  instructor: string;
  prerequisites: string[];
  description: string;
  objectives: string[];
  outcomes: CourseOutcome[];
  units: SyllabusUnit[];
  labComponent?: string[];
  textbooks: string[];
  references: string[];
  evaluation: EvaluationComponent[];
  academicYear: string;
  lastUpdated: string; // ISO date
  status: "Published" | "Needs review" | "Draft";
}

export type CifSection =
  | "overview"
  | "outcomes"
  | "syllabus"
  | "evaluation"
  | "books";

export const SECTION_LABELS: Record<CifSection, string> = {
  overview: "Overview",
  outcomes: "Outcomes",
  syllabus: "Syllabus",
  evaluation: "Evaluation",
  books: "Books",
};

export type Role = "student" | "faculty";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: number;
  // Rich attachments an assistant message can carry.
  cif?: string; // course code
  focus?: CifSection;
  courses?: string[]; // list of course codes
  suggestions?: string[];
  /** Faculty suggested for a research interest. */
  mentors?: { interest: string; matches: { id: string; matched: string[] }[] };
}

export interface ClassroomMember {
  email: string;
  addedAt: number;
}

export interface PostAttachment {
  name: string;
  size: number;
  /** Set when the file was recognised as a CIF and added to the knowledge graph. */
  cif?: { code: string; title: string; updated: boolean; extractor: "claude" | "rules"; warnings: string[] };
}

export interface ClassroomPost {
  id: string;
  author: string; // email
  text: string;
  createdAt: number;
  attachment?: PostAttachment;
}

export interface Classroom {
  id: string;
  name: string;
  section: string;
  courseCode?: string; // links the classroom to a CIF
  owner: string; // faculty email
  members: ClassroomMember[];
  posts: ClassroomPost[];
  createdAt: number;
}
