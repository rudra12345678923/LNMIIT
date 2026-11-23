import type { StudyLog } from "@/lib/academics";
import type { ConnectionItem, MentorRequest } from "@/lib/mentoring";

/** A mentee's progress, from tasks in the shared space, their updates and logged study time. */
export function menteeProgress(r: MentorRequest, items: ConnectionItem[], logs: StudyLog[]) {
  const mine = items.filter((i) => i.requestId === r.id);
  const tasks = mine.filter((i) => i.kind === "task");
  const done = tasks.filter((t) => t.done).length;
  const studentActs = mine.filter((i) => i.by === "student").map((i) => i.createdAt);
  const weekAgo = Date.now() - 7 * 86_400_000;
  const studyLogs = logs.filter((l) => l.email === r.studentEmail);
  const lastLog = studyLogs.map((l) => new Date(l.date).getTime()).sort((a, b) => b - a)[0];
  const last = Math.max(r.createdAt, ...studentActs, lastLog ?? 0);
  const week = studyLogs.filter((l) => new Date(l.date).getTime() >= weekAgo - 86_400_000).reduce((a, l) => a + l.minutes, 0);
  const overdue = tasks.filter((t) => !t.done && t.due && new Date(t.due).getTime() < Date.now() - 86_400_000).length;
  const status = Date.now() - last > 10 * 86_400_000 ? "Quiet" : overdue ? "Behind" : "Active";
  return { tasks: tasks.length, done, overdue, last, week, updates: mine.filter((i) => i.kind === "update").length, status: status as "Quiet" | "Behind" | "Active" };
}

export function agoDays(t: number) {
  const d = Math.floor((Date.now() - t) / 86_400_000);
  return d <= 0 ? "Today" : d === 1 ? "Yesterday" : `${d} days ago`;
}
