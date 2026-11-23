import { allCourses } from "@/lib/knowledge";
import type { CIF } from "@/lib/types";

const STOP = new Set([
  "give", "me", "the", "cif", "of", "for", "show", "a", "an", "course", "subject", "information", "form",
  "please", "pls", "what", "is", "are", "i", "want", "need", "can", "you", "get", "about", "tell", "on", "in",
  "to", "and", "send", "open", "find", "details", "detail", "info", "its", "it", "which", "how", "many",
]);

export function normalize(s: string) {
  return s.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function tokens(s: string) {
  return normalize(s).split(" ").filter((t) => t && !STOP.has(t));
}

function editDistance(a: string, b: string) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

/** Score how well a free-text query refers to a course. 0 = no match. */
export function scoreCourse(query: string, cif: CIF): number {
  const q = normalize(query);
  const qTokens = tokens(query);
  if (!qTokens.length) return 0;
  let score = 0;

  // Exact course code ("cse2011", "cse 2011")
  const compact = q.replace(/\s/g, "");
  if (compact.includes(cif.code.toLowerCase())) score += 100;

  // Full title or alias phrase appears in the query
  const title = normalize(cif.title);
  if (q.includes(title)) score += 60;
  for (const alias of cif.aliases) {
    const a = normalize(alias);
    if (new RegExp(`(^| )${a}( |$)`).test(q)) score += a.length <= 3 ? 50 : 55;
  }

  // Token overlap with title words, tolerant to small typos
  const titleTokens = tokens(cif.title);
  for (const t of qTokens) {
    if (t.length < 3) continue;
    for (const tt of titleTokens) {
      if (tt === t) score += 12;
      else if (tt.startsWith(t) && t.length >= 4) score += 8;
      else if (t.length >= 5 && editDistance(t, tt) <= 2) score += 7;
    }
  }
  return score;
}

export function findCourses(query: string, limit = 5) {
  return allCourses().map((c) => ({ cif: c, score: scoreCourse(query, c) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/** Simple filter used by the course browser search box. */
export function filterCourses(text: string) {
  const q = normalize(text);
  if (!q) return allCourses();
  return allCourses().filter((c) => {
    const hay = normalize([c.code, c.title, c.department, ...c.aliases].join(" "));
    return q.split(" ").every((t) => hay.includes(t));
  });
}
