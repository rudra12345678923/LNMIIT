import fs from "node:fs/promises";
import path from "node:path";
import type { Bloom, CIF, CourseType, Department } from "@/lib/types";
import type { GraphEdge, GraphNode, KnowledgeGraph, TrustTier } from "@/lib/graph-types";
import { bullets, knowledgeDir, linksIn, parseConcept, plain, resolveLink, sections, table, type Frontmatter } from "./markdown";
import type { BundleState, ClassroomRecord, CourseRecord } from "./write";

// Reads an OKF bundle into (1) a generic knowledge graph, as any OKF consumer
// would, and (2) the app's CIF objects, rebuilt from the course, unit, outcome
// and book concepts. Unknown keys, unknown types and broken links are allowed.

const RELATION: Record<string, string> = {
  prerequisites: "requires",
  units: "has unit",
  topics: "covers",
  outcomes: "has outcome",
  textbooks: "textbook",
  "reference books": "reference book",
  "taught in": "taught in",
  "appears in": "appears in",
  "used by": "used by",
  offers: "offers",
  course: "for course",
  sections: "contains",
};

interface Raw { id: string; fm: Frontmatter | null; body: string; error?: string }

async function walk(root: string, dir = ""): Promise<string[]> {
  const out: string[] = [];
  let entries: import("node:fs").Dirent[] = [];
  try { entries = await fs.readdir(path.join(root, dir), { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (e.name.startsWith(".")) continue;
    const rel = dir ? `${dir}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...(await walk(root, rel)));
    else if (e.name.endsWith(".md")) out.push(rel);
  }
  return out;
}

function trust(fm: Frontmatter): TrustTier {
  const gen = fm.generated as { at?: string } | undefined;
  const events = Array.isArray(fm.verified) ? (fm.verified as { by?: string; at?: string }[]) : [];
  const valid = events.filter((v) => v?.by && v.at && (!gen?.at || String(v.at) >= String(gen.at)));
  if (valid.some((v) => /^(human|team):/.test(v.by!))) return "human-reviewed";
  return valid.length ? "machine-confirmed" : "unverified";
}

export async function readBundle(root = knowledgeDir()) {
  const files = await walk(root);
  const raws: Raw[] = await Promise.all(
    files.map(async (rel) => ({ id: rel.replace(/\.md$/, ""), ...parseConcept(await fs.readFile(path.join(root, rel), "utf8")) })),
  );

  const issues: string[] = [];
  const rootIndex = raws.find((r) => r.id === "index");
  const logRaw = raws.find((r) => r.id === "log");
  const concepts = raws.filter((r) => path.posix.basename(r.id) !== "index" && path.posix.basename(r.id) !== "log");

  const nodes: GraphNode[] = [];
  for (const r of concepts) {
    if (!r.fm) { issues.push(`${r.id}.md: ${r.error ?? "no frontmatter"}`); continue; }
    if (typeof r.fm.type !== "string" || !r.fm.type.trim()) { issues.push(`${r.id}.md: missing \`type\``); continue; }
    const gen = r.fm.generated as { by?: string; at?: string } | undefined;
    nodes.push({
      id: r.id,
      type: r.fm.type,
      title: typeof r.fm.title === "string" ? r.fm.title : path.posix.basename(r.id),
      description: typeof r.fm.description === "string" ? r.fm.description : undefined,
      tags: Array.isArray(r.fm.tags) ? r.fm.tags.map(String) : [],
      status: typeof r.fm.status === "string" ? r.fm.status : undefined,
      trust: trust(r.fm),
      generatedBy: gen?.by,
      generatedAt: gen?.at ? String(gen.at) : undefined,
      sources: Array.isArray(r.fm.sources) ? (r.fm.sources as GraphNode["sources"]).filter((s) => s?.resource) : [],
      body: r.body,
    });
  }

  const ids = new Set(nodes.map((n) => n.id));
  const edges: GraphEdge[] = [];
  const seen = new Set<string>();
  for (const r of concepts) {
    if (!ids.has(r.id)) continue;
    for (const [heading, lines] of sections(r.body)) {
      for (const l of linksIn(lines.join("\n"))) {
        const target = resolveLink(r.id, l.href);
        if (!target || target === r.id) continue;
        if (!ids.has(target)) { if (!target.endsWith("/index")) issues.push(`${r.id}.md links to missing ${target}.md`); continue; }
        const label = RELATION[heading.toLowerCase()] ?? (heading ? heading.toLowerCase() : target.startsWith("departments/") ? "offered by" : target.startsWith("courses/") ? "part of" : "mentions");
        const key = `${r.id}>${target}>${label}`;
        if (seen.has(key)) continue;
        seen.add(key);
        edges.push({ source: r.id, target, label });
      }
    }
    // Path-valued frontmatter fields are edges too (OKF 0.3).
    const sup = r.fm?.superseded_by;
    if (typeof sup === "string") {
      const t = resolveLink(r.id, sup.endsWith(".md") ? sup : `${sup}.md`);
      if (t && ids.has(t)) edges.push({ source: r.id, target: t, label: "superseded by" });
    }
  }

  const log: KnowledgeGraph["log"] = [];
  if (logRaw) {
    for (const [h, lines] of sections(logRaw.body)) if (/^\d{4}-\d{2}-\d{2}$/.test(h)) log.push({ date: h, entries: bullets(lines) });
  }

  const graph: KnowledgeGraph = {
    title: (rootIndex?.fm?.title as string) ?? "Knowledge",
    okfVersion: String(rootIndex?.fm?.okf_version ?? "0.3"),
    nodes,
    edges,
    issues,
    log,
  };
  return { graph, state: toState(concepts) };
}

const STATUS_FROM: Record<string, CIF["status"]> = { stable: "Published", draft: "Draft" };

function toState(concepts: Raw[]): BundleState {
  const byId = new Map(concepts.map((c) => [c.id, c]));
  const courses: CourseRecord[] = [];

  for (const c of concepts) {
    const fm = c.fm;
    if (!fm || fm.type !== "Course" || typeof fm["x-code"] !== "string") continue;
    const s = sections(c.body);
    const linked = (heading: string) =>
      linksIn((s.get(heading) ?? []).filter((l) => !/^\[\^/.test(l)).join("\n")) // skip footnotes like [^cif]
        .map((l) => ({ text: l.text, concept: byId.get(resolveLink(c.id, l.href) ?? "") }));

    const intro = (s.get("") ?? []).filter((l) => !/^#\s/.test(l) && !/^\[\^/.test(l));
    const paragraphs = intro.join("\n").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

    const units = linked("Units").filter((u) => u.concept?.fm).map(({ concept }) => {
      const us = sections(concept!.body);
      return {
        title: String(concept!.fm!.title),
        hours: Number(concept!.fm!["x-hours"] ?? 0),
        topics: linksIn((us.get("Topics") ?? []).join("\n")).map((l) => l.text),
      };
    });

    const outcomes = linked("Outcomes").filter((o) => o.concept?.fm).map(({ text, concept }) => ({
      id: String(concept!.fm!["x-co"] ?? text),
      bloom: String(concept!.fm!["x-bloom"] ?? "Understand") as Bloom,
      text: String(concept!.fm!.description ?? ""),
    }));

    const books = (h: string, key: string) => {
      const own = fm[key];
      const links = linked(h);
      return Array.isArray(own) && own.length === links.length
        ? own.map(String)
        : links.map(({ text, concept }) => String(concept?.fm?.["x-citation"] ?? text));
    };

    const status = (fm.tags as string[] | undefined)?.includes("needs-review") ? "Needs review" : STATUS_FROM[String(fm.status)] ?? "Draft";
    const sourceFile = (fm.sources as { id?: string; resource?: string }[] | undefined)?.find((x) => x.id === "cif")?.resource?.replace(/^\//, "");
    const credits = (fm["x-credits"] ?? {}) as CIF["credits"];

    courses.push({
      generatedBy: String((fm.generated as { by?: string } | undefined)?.by ?? "unknown"),
      sourceFile,
      cif: {
        code: fm["x-code"],
        title: String(fm.title ?? fm["x-code"]),
        aliases: (fm["x-aliases"] as string[] | undefined) ?? [],
        department: String(fm["x-department"] ?? "CSE") as Department,
        semester: Number(fm["x-semester"] ?? 0),
        type: String(fm["x-course-type"] ?? "Core") as CourseType,
        credits: { L: Number(credits.L ?? 0), T: Number(credits.T ?? 0), P: Number(credits.P ?? 0), C: Number(credits.C ?? 0) },
        instructor: String(fm["x-instructor"] ?? "To be updated"),
        prerequisites: bullets(s.get("Prerequisites")).map(plain).filter((p) => p && p !== "None."),
        description: plain(paragraphs[0] ?? ""),
        objectives: bullets(s.get("Objectives")).map(plain),
        outcomes,
        units,
        labComponent: s.has("Lab component") ? bullets(s.get("Lab component")).map(plain) : undefined,
        textbooks: books("Textbooks", "x-textbooks"),
        references: books("Reference books", "x-references"),
        evaluation: table(s.get("Evaluation")).map(([component, w]) => ({ component, weight: Number(w) || 0 })),
        academicYear: String(fm["x-academic-year"] ?? ""),
        lastUpdated: String(fm["x-last-updated"] ?? ""),
        status,
      },
    });
  }

  const classrooms: ClassroomRecord[] = concepts
    .filter((c) => c.fm?.type === "Classroom" && c.fm["x-classroom-id"])
    .map((c) => ({
      id: String(c.fm!["x-classroom-id"]),
      name: String(c.fm!.title ?? c.fm!["x-classroom-id"]),
      courses: (c.fm!["x-courses"] as string[] | undefined) ?? [],
      shared: (c.fm!["x-shared"] as ClassroomRecord["shared"] | undefined) ?? [],
    }));

  courses.sort((a, b) => a.cif.code.localeCompare(b.cif.code));
  return { courses, classrooms };
}
