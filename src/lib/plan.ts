// SAMPLE Google Classroom feed and the "evening plan" built from it.
// Later: the feed comes from the Classroom API (via the MCP server) and the
// summaries/estimates come from the model. The page only depends on `Plan`.

export type FeedKind = "assignment" | "material" | "announcement";

export interface FeedItem {
  id: string;
  course: string; // course code
  courseName: string;
  kind: FeedKind;
  title: string;
  postedHoursAgo: number;
  dueInHours?: number;
  attachments?: string[];
  summary: string; // what the summariser would produce
  estimateMin?: number;
}

const FEED: FeedItem[] = [
  {
    id: "se-srs", course: "CS311", courseName: "Software Engineering", kind: "assignment",
    title: "Project milestone 1: SRS document", postedHoursAgo: 5, dueInHours: 40,
    attachments: ["srs_template.docx"],
    summary: "Write the software requirement specification for your team project using the template; include a use-case diagram and at least three non-functional requirements.",
    estimateMin: 120,
  },
  {
    id: "se-slides", course: "CS311", courseName: "Software Engineering", kind: "material",
    title: "Lecture 14 slides: Basis path testing", postedHoursAgo: 7,
    attachments: ["L14_basis_path.pdf"],
    summary: "Covers flow graphs and cyclomatic complexity. The worked example on counting independent paths is likely quiz material.",
    estimateMin: 30,
  },
  {
    id: "dsa-quiz", course: "CS121", courseName: "Data Structures and Algorithms", kind: "announcement",
    title: "Quiz 2 on Thursday", postedHoursAgo: 3, dueInHours: 88,
    summary: "Quiz 2 is on Thursday in class: binary search trees, AVL rotations and heaps.",
    estimateMin: 60,
  },
  {
    id: "dsa-lab", course: "CS121", courseName: "Data Structures and Algorithms", kind: "assignment",
    title: "Lab 5: Binary search tree operations", postedHoursAgo: 30, dueInHours: 18,
    summary: "Implement insert, delete and inorder traversal for a BST in C, with test cases for deleting a node with two children.",
    estimateMin: 90,
  },
  {
    id: "ccn-reading", course: "CC221", courseName: "Computer Communication Networks", kind: "material",
    title: "Reading: TCP congestion control (Kurose 3.7)", postedHoursAgo: 9,
    attachments: ["kurose_3_7.pdf"],
    summary: "Slow start, congestion avoidance and fast recovery. Focus on the cwnd graph; the instructor said it will be asked in the mid-term.",
    estimateMin: 45,
  },
  {
    id: "dl-hw", course: "CS331", courseName: "Deep Learning", kind: "assignment",
    title: "Assignment 2: Logistic regression from scratch", postedHoursAgo: 52, dueInHours: 130,
    attachments: ["a2.ipynb"],
    summary: "Implement gradient descent for logistic regression in NumPy, then compare with a one-layer Keras model on the given dataset.",
    estimateMin: 180,
  },
];

export interface Todo {
  id: string;
  title: string;
  course: string;
  courseName: string;
  dueInHours?: number;
  estimateMin: number;
  why: string;
  priority: "high" | "medium" | "low";
}

export interface Block {
  start: string; // "16:00"
  end: string;
  title: string;
  course?: string;
}

export interface Plan {
  generatedAt: Date;
  newToday: FeedItem[];
  byCourse: { course: string; courseName: string; items: FeedItem[] }[];
  todos: Todo[];
  schedule: Block[];
  totalMin: number;
}

const fmt = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

export function buildPlan(now = new Date()): Plan {
  const newToday = FEED.filter((f) => f.postedHoursAgo <= 24);

  const byCourseMap = new Map<string, { course: string; courseName: string; items: FeedItem[] }>();
  for (const f of newToday) {
    const g = byCourseMap.get(f.course) ?? { course: f.course, courseName: f.courseName, items: [] };
    g.items.push(f);
    byCourseMap.set(f.course, g);
  }

  const todos: Todo[] = FEED.filter((f) => f.estimateMin)
    .map((f) => {
      const due = f.dueInHours;
      const priority: Todo["priority"] = due !== undefined && due <= 24 ? "high" : due !== undefined && due <= 72 ? "medium" : "low";
      const title =
        f.kind === "material" ? `Review ${f.title.replace(/^Reading: /, "")}` :
        f.kind === "announcement" ? `Revise for ${f.title.replace(/ on .*/, "")}` : f.title;
      const why =
        f.kind === "material" ? "New material shared today" :
        f.kind === "announcement" ? "Announced today" :
        due !== undefined && due <= 24 ? "Due tomorrow" : "Assignment in progress";
      return { id: f.id, title, course: f.course, courseName: f.courseName, dueInHours: due, estimateMin: f.estimateMin!, why, priority };
    })
    .sort((a, b) => (a.dueInHours ?? 999) - (b.dueInHours ?? 999));

  // Tomorrow's schedule: fit to-dos after classes (assumed to end 4 PM), with breaks.
  const schedule: Block[] = [{ start: "09:00", end: "16:00", title: "Classes" }];
  let t = 16 * 60 + 30;
  for (const todo of todos.slice(0, 4)) {
    const len = Math.min(todo.estimateMin, 90);
    schedule.push({ start: fmt(t), end: fmt(t + len), title: todo.title, course: todo.course });
    t += len + 15;
    if (t >= 19 * 60 && t < 20 * 60) { schedule.push({ start: fmt(t), end: fmt(t + 45), title: "Dinner break" }); t += 45; }
  }

  return {
    generatedAt: now,
    newToday,
    byCourse: [...byCourseMap.values()],
    todos,
    schedule,
    totalMin: todos.reduce((s, x) => s + x.estimateMin, 0),
  };
}

export function dueLabel(h?: number) {
  if (h === undefined) return "No due date";
  if (h <= 24) return "Due tomorrow";
  const d = Math.round(h / 24);
  return `Due in ${d} days`;
}

export function to12h(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}
