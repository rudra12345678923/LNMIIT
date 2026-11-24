"use client";

import { createContext, useCallback, useContext, useMemo } from "react";
import { addDays } from "@/lib/academics";
import { uid } from "@/lib/user-data";
import { useSharedStore } from "@/lib/shared-store";

// Course tutor data: the doubts students ask (and the faculty review of each
// answer), and practice-quiz attempts. Shared so the instructor sees which
// topics confuse the class most.

export interface TutorAnswer {
  answer: string;
  topic: string;
  unit: string;
  outcome: string;
  inSyllabus: "Yes" | "Partly" | "No";
  followups: string[];
  source: "claude" | "rules";
  warnings: string[];
}

export interface Doubt extends Omit<TutorAnswer, "warnings"> {
  id: string;
  email: string;
  classroomId?: string;
  courseCode: string;
  question: string;
  status: "open" | "verified" | "corrected";
  facultyNote?: string;
  createdAt: number;
}

export interface QuizQuestion { question: string; options: string[]; correct: number; explain: string; topic: string }
export interface QuizAttempt {
  id: string;
  email: string;
  classroomId?: string;
  courseCode: string;
  score: number;
  total: number;
  perTopic: Record<string, { right: number; total: number }>;
  at: number;
}

interface Data { doubts: Doubt[]; attempts: QuizAttempt[] }

interface Store {
  ready: boolean;
  doubts: Doubt[];
  attempts: QuizAttempt[];
  addDoubt: (d: Omit<Doubt, "id" | "createdAt" | "status">) => Doubt;
  reviewDoubt: (id: string, status: Doubt["status"], note?: string) => void;
  addAttempt: (a: Omit<QuizAttempt, "id" | "at">) => void;
}

const Ctx = createContext<Store | null>(null);
const KEY = "tutor-v1";
const DAY = 86_400_000;

function seed(): Data {
  const now = Date.now();
  const d = (email: string, question: string, topic: string, unit: string, outcome: string, answer: string, back: number, status: Doubt["status"] = "open"): Doubt => ({
    id: uid(), email: `${email}@lnmiit.ac.in`, classroomId: "se-a", courseCode: "CS311", question, topic, unit, outcome, answer, inSyllabus: "Yes",
    followups: [], source: "claude", status, createdAt: now - back * DAY,
  });
  const doubts: Doubt[] = [
    d("23ucs077", "What is the difference between coupling and cohesion? I always mix them up.", "Coupling and cohesion", "Software Design and Implementation", "CO3",
      "Cohesion is about what happens inside one module: how closely its parts belong together. Coupling is about what happens between modules: how much one depends on another.\n\nA good design has high cohesion and low coupling. For example, a PaymentService that only handles payments is highly cohesive. If OrderService reads PaymentService's internal variables directly, the two are tightly coupled; if it only calls pay(amount), they are loosely coupled.\n\nA quick test: if changing one module forces you to change another, coupling is too high.", 2),
    d("23ucs103", "How do I calculate cyclomatic complexity from code?", "Cyclomatic complexity", "Software Testing and Maintenance", "CO4",
      "Draw the control-flow graph, then use V(G) = E − N + 2, where E is edges and N is nodes. A shortcut that gives the same answer: count the decision points (if, while, for, case, && and ||) and add 1.\n\nExample: a function with one if-else and one while loop has 2 decisions, so V(G) = 3. That also tells you basis path testing needs at least 3 test cases.", 1, "verified"),
    d("23ucs118", "Is coupling the same as dependency injection?", "Coupling and cohesion", "Software Design and Implementation", "CO3",
      "No. Coupling is a property of a design: how strongly modules depend on each other. Dependency injection is a technique that reduces coupling, by passing a module the things it needs instead of letting it create them itself.", 3),
    d("23ucs045", "When should we use the spiral model instead of waterfall?", "Spiral model", "Fundamentals of Software Engineering", "CO1",
      "Use the spiral model when the project is large and risky, and requirements are likely to change: each loop plans, analyses risk, builds and reviews. Waterfall suits small projects with fixed, well-understood requirements, because each phase finishes before the next starts.", 5),
    d("23ucs012", "What is basis path testing?", "Basis path testing", "Software Testing and Maintenance", "CO4",
      "Basis path testing is a white-box technique: you find a set of independent paths through the code (as many as its cyclomatic complexity) and write one test for each, so every statement and branch runs at least once.", 1),
  ];
  const attempts: QuizAttempt[] = [
    { email: "23ucs045", score: 8, total: 10 }, { email: "23ucs012", score: 9, total: 10 }, { email: "23ucs077", score: 6, total: 10 },
    { email: "23ucs103", score: 4, total: 10 }, { email: "23ucs103", score: 5, total: 10 }, { email: "23ucs214", score: 4, total: 10 },
  ].map((a, i) => ({
    id: uid(), email: `${a.email}@lnmiit.ac.in`, classroomId: a.email.startsWith("23ucs2") ? "dsa-b" : "se-a", courseCode: a.email.startsWith("23ucs2") ? "CS121" : "CS311",
    score: a.score, total: a.total, at: addDays(new Date(), -(i % 4) - 1).getTime(),
    perTopic: (a.email.startsWith("23ucs2")
      ? { "Binary search trees": { right: Math.round(a.score / 2), total: 5 }, Heaps: { right: a.score - Math.round(a.score / 2), total: 5 } }
      : { "Coupling and cohesion": { right: Math.max(0, Math.round(a.score / 2) - 1), total: 5 }, "Waterfall model": { right: a.score - Math.max(0, Math.round(a.score / 2) - 1), total: 5 } }) as QuizAttempt["perTopic"],
  }));
  return { doubts, attempts };
}

export function TutorProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useSharedStore<Data>(KEY, seed);
  const addDoubt = useCallback((d: Omit<Doubt, "id" | "createdAt" | "status">) => {
    const doubt: Doubt = { ...d, id: uid(), createdAt: Date.now(), status: "open" };
    setData((x) => ({ ...x, doubts: [doubt, ...x.doubts] }));
    return doubt;
  }, [setData]);
  const reviewDoubt = useCallback((id: string, status: Doubt["status"], note?: string) =>
    setData((x) => ({ ...x, doubts: x.doubts.map((d) => (d.id === id ? { ...d, status, facultyNote: note ?? d.facultyNote } : d)) })), [setData]);
  const addAttempt = useCallback((a: Omit<QuizAttempt, "id" | "at">) => setData((x) => ({ ...x, attempts: [{ ...a, id: uid(), at: Date.now() }, ...x.attempts] })), [setData]);

  const value = useMemo<Store>(() => ({ ready: !!data, doubts: data?.doubts ?? [], attempts: data?.attempts ?? [], addDoubt, reviewDoubt, addAttempt }), [data, addDoubt, reviewDoubt, addAttempt]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTutor() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useTutor must be used inside <TutorProvider>");
  return v;
}
