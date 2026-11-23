import { allCourses, knowledgeGraph } from "@/lib/knowledge";
import { normalize } from "@/lib/search";
import type { CIF } from "@/lib/types";
import type { GraphNode } from "@/lib/graph-types";

// Answers that come from walking the knowledge graph instead of retrieving
// text chunks: every hop follows an explicit link between OKF concepts, so each
// answer can say exactly which unit, course or book it came from.

const courseNodeId = (code: string) => `courses/${code.toLowerCase()}`;
const codeOf = (id: string) => allCourses().find((c) => courseNodeId(c.code) === id)?.code;

function out(id: string, label: string) {
  return knowledgeGraph().edges.filter((e) => e.source === id && e.label === label).map((e) => e.target);
}
function into(id: string, label: string) {
  return knowledgeGraph().edges.filter((e) => e.target === id && e.label === label).map((e) => e.source);
}
const node = (id: string) => knowledgeGraph().nodes.find((n) => n.id === id);

const FILLER = new Set(["which", "what", "where", "courses", "course", "subjects", "subject", "cover", "covers", "covered", "teach", "teaches", "taught", "is", "are", "the", "a", "an", "in", "on", "about", "do", "does", "we", "i", "learn", "study", "studied", "include", "includes", "topic", "topics", "of", "used", "use", "uses", "book", "books", "textbook", "who", "by"]);

const stem = (w: string) => (w.length > 5 ? w.replace(/(ing|ion|ions|es|s|ed)$/, "") : w);


function matchNodes(type: string, query: string): GraphNode[] {
  const words = normalize(query).split(" ").filter((w) => w && !FILLER.has(w));
  if (!words.length) return [];
  const phrase = words.join(" ");
  return knowledgeGraph()
    .nodes.filter((n) => n.type === type)
    .map((n) => {
      const t = normalize(n.title);
      // Books are also found by author: the citation lives in the description.
      const d = type === "Book" ? ` ${normalize(n.description ?? "")} ` : "";
      const score = t === phrase ? 100 : t.includes(phrase) ? 60 : words.every((w) => t.includes(w)) ? 40 : words.every((w) => t.includes(stem(w))) ? 30
        : d && words.every((w) => d.includes(` ${w} `)) ? 20 : 0;
      return { n, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.n);
}

/** "Which courses cover dynamic programming?" → topic → units → courses. */
export function coursesCoveringTopic(query: string) {
  const topics = matchNodes("Topic", query).slice(0, 6);
  const hits: { topic: string; unit: string; code: string }[] = [];
  for (const t of topics)
    for (const u of into(t.id, "covers"))
      for (const c of into(u, "has unit")) {
        const code = codeOf(c);
        if (code) hits.push({ topic: t.title, unit: node(u)?.title ?? u, code });
      }
  return hits;
}

/** "Which courses use Cormen?" → book → courses. */
export function coursesUsingBook(query: string) {
  const books = matchNodes("Book", query).slice(0, 6);
  return books.map((b) => ({
    book: b.title,
    citation: b.description ?? "",
    courses: [...into(b.id, "textbook").map((c) => ({ c, role: "textbook" })), ...into(b.id, "reference book").map((c) => ({ c, role: "reference" }))]
      .map(({ c, role }) => ({ code: codeOf(c)!, role }))
      .filter((x) => x.code),
  }));
}

/** Full prerequisite chain, nearest first, following "requires" links. */
export function prerequisiteChain(cif: CIF) {
  const seen = new Set<string>();
  const layers: string[][] = [];
  let frontier = [courseNodeId(cif.code)];
  while (frontier.length) {
    const next = frontier.flatMap((id) => out(id, "requires")).filter((id) => !seen.has(id));
    next.forEach((id) => seen.add(id));
    const codes = [...new Set(next.map(codeOf).filter((x): x is string => !!x))];
    if (codes.length) layers.push(codes);
    frontier = [...new Set(next)];
  }
  // Prerequisites named in the CIF that are not (yet) courses in the graph.
  const known = new Set(layers.flat().map((c) => allCourses().find((x) => x.code === c)?.title.toLowerCase()));
  const unlinked = cif.prerequisites.filter((p) => !known.has(p.toLowerCase()));
  return { layers, unlinked };
}

/** Courses that list this one as a prerequisite. */
export function unlocks(cif: CIF) {
  return into(courseNodeId(cif.code), "requires").map(codeOf).filter((x): x is string => !!x);
}

/** What two courses share: topics and books. */
export function overlap(a: CIF, b: CIF) {
  const topicsOf = (c: CIF) => new Set(out(courseNodeId(c.code), "has unit").flatMap((u) => out(u, "covers")));
  const booksOf = (c: CIF) => new Set([...out(courseNodeId(c.code), "textbook"), ...out(courseNodeId(c.code), "reference book")]);
  const ta = topicsOf(a), tb = topicsOf(b), ba = booksOf(a), bb = booksOf(b);
  return {
    topics: [...ta].filter((t) => tb.has(t)).map((t) => node(t)?.title ?? t),
    books: [...ba].filter((t) => bb.has(t)).map((t) => node(t)?.title ?? t),
    aRequiresB: out(courseNodeId(a.code), "requires").includes(courseNodeId(b.code)),
    bRequiresA: out(courseNodeId(b.code), "requires").includes(courseNodeId(a.code)),
  };
}
