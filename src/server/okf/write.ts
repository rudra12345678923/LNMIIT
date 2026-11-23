import fs from "node:fs/promises";
import path from "node:path";
import { DEPARTMENTS, type CIF } from "@/lib/types";
import { knowledgeDir, link, parseConcept, serializeConcept, slugify, type Frontmatter } from "./markdown";

// Renders the whole knowledge base as an Open Knowledge Format (OKF v0.3)
// bundle: one Markdown concept per course, syllabus unit, topic, outcome,
// book, department and classroom, connected by ordinary Markdown links.
//
// Writing is idempotent. A concept whose content did not change keeps its
// `generated` timestamp and its `verified` events, so a faculty review stays
// valid until the CIF itself changes.

export const PRODUCER = "lnmiit-okf/0.1";

export interface CourseRecord {
  cif: CIF;
  generatedBy: string; // actor that produced the structured CIF
  sourceFile?: string; // bundle-relative path of the original file, e.g. references/cifs/cse3021.pdf
}

export interface ClassroomRecord {
  id: string;
  name: string;
  courses: string[]; // course codes
  shared: { file: string; course: string; at: string; by?: string }[];
}

export interface BundleState {
  courses: CourseRecord[];
  classrooms: ClassroomRecord[];
}

type Concept = { fm: Frontmatter; body: string; by: string };

export const courseId = (code: string) => `courses/${code.toLowerCase()}`;
const unitId = (code: string, n: number) => `units/${code.toLowerCase()}-u${n}`;
const outcomeId = (code: string, co: string) => `outcomes/${code.toLowerCase()}-${slugify(co)}`;
const topicId = (t: string) => `topics/${slugify(t)}`;
function bookId(c: string) {
  // Same title by different authors (e.g. two "Signals and Systems") are different books.
  const first = c.split(/,\s*/)[0]?.trim() ?? "";
  const surname = AUTHOR.test(first) || PERSON.test(first) ? first.split(/\s+/).pop() : "";
  return `books/${slugify(`${bookTitle(c)} ${surname}`)}`;
}
const deptId = (d: string) => `departments/${d.toLowerCase()}`;
const classroomId = (id: string) => `classrooms/${slugify(id)}`;

const AUTHOR = /^(?:and\s+)?(?:\p{Lu}\.\s?)+\p{Lu}[\p{L}'’-]+(?:\s\p{Lu}[\p{L}'’-]+)*(?:\set al\.?)?$|^et al\.?$/u;
const NOT_TITLE = /^(?:\d+(?:st|nd|rd|th)\s+ed|ed$|edition|vol$|[0-9]{4}$)|press\b|publish|pearson|wiley|springer|mcgraw|oxford|cambridge|addison|prentice|elsevier|o'reilly|universities|morgan|cengage|tata|phi\b|\bmit\b|\bcrc\b|routledge|harpercollins|penguin|microsoft|gazette|\bltd\b|\binc\b|\bco$|dhanpat|jones and bartlett|new age|brealey|penram|peregrinus|brooks\/cole|macmillan|microdigitaled|world scientific|khanna|vikas|narosa|chand|mdpi|no starch|ieee|book trust|universal law|lexisnexis|eastern economy/i;
const PERSON = /^(?:(?:\p{Lu}\.\s?|\p{Lu}[\p{L}'’-]+\s|(?:de|van|von|da|del)\s)){1,3}\p{Lu}[\p{L}'’-]+$/u;
const EDS = /\s*\((?:eds?\.?)\)$/i;

/**
 * Best-effort title from a free-text citation ("A. B. Author, Title, 3rd ed., Publisher.").
 * Authors come first and the publisher, edition and year last. The title is
 * whatever sits between them, so titles with commas ("Circuits, Devices and
 * Systems") stay whole. With full first names ("David M. Pozar, Microwave
 * Engineering") the last part before the publisher is taken.
 */
export function bookTitle(citation: string) {
  const parts = citation.replace(/\s+/g, " ").split(/,\s*/).map((p) => p.trim().replace(/\.$/, "")).filter(Boolean);
  const isAuthor = (p: string) => AUTHOR.test(p.replace(EDS, ""));
  let stop = parts.findIndex((p, i) => i > 0 && NOT_TITLE.test(p));
  if (stop === -1) stop = parts.length;
  const lastAuthor = parts.slice(0, stop).map(isAuthor).lastIndexOf(true);
  let t: string | undefined;
  if (lastAuthor >= 0) {
    // Co-authors written with full first names ("Xi Zhang", "C. de Boor") can follow the last initialled one.
    const body = parts.slice(lastAuthor + 1, stop);
    const list = body.some((p) => /^and\b/i.test(p)); // "Architecture, Programming, and Applications"
    while (!list && body.length > 1 && PERSON.test(body[0])) body.shift();
    t = body.join(", ") || undefined;
  }
  else if (stop > 2 && parts.slice(2, stop).some((p) => /^and\b/i.test(p)) || /:/.test(parts[1] ?? "") && stop > 2) t = parts.slice(1, stop).join(", ");
  t ??= parts.slice(0, stop).filter((p) => !isAuthor(p) && !NOT_TITLE.test(p) && p.split(" ").length >= 2).pop()
    ?? parts.find((p) => !isAuthor(p)) ?? citation;
  return t.replace(EDS, "");
}

const STATUS = { Published: "stable", "Needs review": "draft", Draft: "draft" } as const;

function render(state: BundleState): Map<string, Concept> {
  const out = new Map<string, Concept>();
  const put = (id: string, by: string, fm: Frontmatter, body: string) => out.set(id, { fm, body, by });
  const byTitle = new Map(state.courses.map((r) => [r.cif.title.toLowerCase(), r.cif]));
  const byCode = new Map(state.courses.map((r) => [r.cif.code.toLowerCase(), r.cif]));
  const topics = new Map<string, { title: string; units: { id: string; course: CIF; unit: string }[] }>();
  const books = new Map<string, { citation: string; title: string; used: { course: CIF; role: string }[] }>();
  const depts = new Map<string, CIF[]>();

  for (const { cif, generatedBy, sourceFile } of state.courses) {
    const cid = courseId(cif.code);
    const sources = [
      ...(sourceFile ? [{ id: "cif", resource: `/${sourceFile}`, title: `Course Information Form, ${cif.code}` }] : []),
      { id: "extracted", resource: `/references/cifs/${cif.code.toLowerCase()}.json`, title: "Structured extraction of the CIF" },
    ];
    const classrooms = state.classrooms.filter((c) => c.courses.includes(cif.code));

    const prereq = cif.prerequisites.map((p) => {
      const hit = byTitle.get(p.toLowerCase()) ?? byCode.get(p.toLowerCase().replace(/\s/g, ""));
      return hit ? `- ${link(hit.title, courseId(hit.code))}` : `- ${p}`;
    });

    const body = [
      `# ${cif.title} (${cif.code})`,
      "",
      `${cif.description} [^cif]`,
      "",
      `Offered by ${link(DEPARTMENTS[cif.department] ?? cif.department, deptId(cif.department))} in semester ${cif.semester}. ${cif.type} course, ${cif.credits.C} credits (L-T-P ${cif.credits.L}-${cif.credits.T}-${cif.credits.P}).`,
      "",
      "## Prerequisites",
      ...(prereq.length ? prereq : ["None."]),
      "",
      "## Objectives",
      ...cif.objectives.map((o) => `- ${o}`),
      "",
      "## Units",
      ...cif.units.map((u, i) => `${i + 1}. ${link(u.title, unitId(cif.code, i + 1))}, ${u.hours} hours`),
      "",
      "## Outcomes",
      ...cif.outcomes.map((o) => `- ${link(o.id, outcomeId(cif.code, o.id))} (${o.bloom}): ${o.text}`),
      ...(cif.labComponent?.length ? ["", "## Lab component", ...cif.labComponent.map((l) => `- ${l}`)] : []),
      "",
      "## Evaluation",
      "| Component | Weight (%) |",
      "| --- | --- |",
      ...cif.evaluation.map((e) => `| ${e.component} | ${e.weight} |`),
      "",
      "## Textbooks",
      ...cif.textbooks.map((b) => `- ${link(bookTitle(b), bookId(b))}`),
      ...(cif.references.length ? ["", "## Reference books", ...cif.references.map((b) => `- ${link(bookTitle(b), bookId(b))}`)] : []),
      ...(classrooms.length ? ["", "## Taught in", ...classrooms.map((c) => `- ${link(c.name, classroomId(c.id))}`)] : []),
      "",
      sourceFile
        ? `[^cif]: Extracted from the [original CIF](/${sourceFile}), ${cif.academicYear}.`
        : `[^cif]: Sample CIF written for development, ${cif.academicYear}. Replace with the official form.`,
    ].join("\n");

    put(cid, generatedBy, {
      type: "Course",
      title: cif.title,
      description: `${cif.code}, ${cif.credits.C}-credit ${cif.type.toLowerCase()} course in semester ${cif.semester}.`,
      tags: [cif.department.toLowerCase(), `semester-${cif.semester}`, slugify(cif.type), ...(cif.status === "Needs review" ? ["needs-review"] : [])],
      status: STATUS[cif.status],
      "x-code": cif.code,
      "x-aliases": cif.aliases,
      "x-department": cif.department,
      "x-semester": cif.semester,
      "x-course-type": cif.type,
      "x-credits": cif.credits,
      "x-instructor": cif.instructor,
      "x-academic-year": cif.academicYear,
      "x-last-updated": cif.lastUpdated,
      // Book concepts are shared, so each course keeps its own citations (edition, year) here.
      "x-textbooks": cif.textbooks,
      "x-references": cif.references,
      sources,
    }, body);

    cif.units.forEach((u, i) => {
      const id = unitId(cif.code, i + 1);
      for (const t of u.topics) {
        const tid = topicId(t);
        const g = topics.get(tid) ?? { title: t, units: [] };
        g.units.push({ id, course: cif, unit: u.title });
        topics.set(tid, g);
      }
      put(id, generatedBy, {
        type: "Syllabus Unit",
        title: u.title,
        description: `Unit ${i + 1} of ${cif.code} ${cif.title}, ${u.hours} hours.`,
        tags: [cif.code.toLowerCase()],
        "x-course": cif.code,
        "x-order": i + 1,
        "x-hours": u.hours,
      }, [`# ${u.title}`, "", `Unit ${i + 1} of ${link(cif.title, cid)}, taught over ${u.hours} hours.`, "", "## Topics", ...u.topics.map((t) => `- ${link(t, topicId(t))}`)].join("\n"));
    });

    cif.outcomes.forEach((o, i) => {
      put(outcomeId(cif.code, o.id), generatedBy, {
        type: "Course Outcome",
        title: `${cif.code} ${o.id}`,
        description: o.text,
        tags: [cif.code.toLowerCase(), slugify(o.bloom)],
        "x-course": cif.code,
        "x-co": o.id,
        "x-order": i + 1,
        "x-bloom": o.bloom,
      }, [`# ${o.id}: ${cif.title}`, "", o.text, "", `Bloom level: ${o.bloom}. Outcome of ${link(cif.title, cid)}.`].join("\n"));
    });

    for (const [list, role] of [[cif.textbooks, "textbook"], [cif.references, "reference"]] as const)
      for (const c of list) {
        const bid = bookId(c);
        const g = books.get(bid) ?? { citation: c, title: bookTitle(c), used: [] };
        g.used.push({ course: cif, role });
        books.set(bid, g);
      }

    depts.set(cif.department, [...(depts.get(cif.department) ?? []), cif]);
  }

  for (const [id, t] of topics)
    put(id, PRODUCER, { type: "Topic", title: t.title, tags: [...new Set(t.units.map((u) => u.course.code.toLowerCase()))] },
      [`# ${t.title}`, "", `Taught in ${t.units.length === 1 ? "one syllabus unit" : `${t.units.length} syllabus units`}.`, "", "## Appears in", ...t.units.map((u) => `- ${link(`${u.course.code}: ${u.unit}`, u.id)}`)].join("\n"));

  for (const [id, b] of books)
    put(id, PRODUCER, { type: "Book", title: b.title, description: b.citation, "x-citation": b.citation },
      [`# ${b.title}`, "", b.citation, "", "## Used by", ...b.used.map((u) => `- ${link(u.course.title, courseId(u.course.code))} (${u.role})`)].join("\n"));

  for (const [d, list] of depts)
    put(deptId(d), PRODUCER, { type: "Department", title: DEPARTMENTS[d as keyof typeof DEPARTMENTS] ?? d, "x-code": d },
      [`# ${DEPARTMENTS[d as keyof typeof DEPARTMENTS] ?? d}`, "", "## Offers", ...list.map((c) => `- ${link(`${c.code} ${c.title}`, courseId(c.code))}`)].join("\n"));

  for (const c of state.classrooms) {
    const linked = c.courses.map((code) => byCode.get(code.toLowerCase())).filter((x): x is CIF => !!x);
    put(classroomId(c.id), PRODUCER, {
      type: "Classroom",
      title: c.name,
      "x-classroom-id": c.id,
      "x-courses": c.courses,
      "x-shared": c.shared,
    }, [
      `# ${c.name}`, "",
      "LNMIIT classroom. CIFs shared here are added to the knowledge graph automatically.", "",
      "## Course", ...(linked.length ? linked.map((x) => `- ${link(`${x.code} ${x.title}`, courseId(x.code))}`) : ["Not linked to a course yet."]),
      ...(c.shared.length ? ["", "## Shared files", ...c.shared.map((s) => `- ${s.file} (${s.course}), ${s.at.slice(0, 10)}`)] : []),
    ].join("\n"));
  }

  return out;
}

const MANAGED = ["courses", "units", "outcomes", "topics", "books", "departments", "classrooms"];

async function walk(dir: string): Promise<string[]> {
  const out: string[] = [];
  let entries: import("node:fs").Dirent[] = [];
  try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p)));
    else out.push(p);
  }
  return out;
}

/** Write the state to disk as an OKF bundle. Returns the concept IDs that changed. */
export async function writeBundle(state: BundleState, opts: { logEntry?: string; now?: Date } = {}) {
  const root = knowledgeDir();
  const now = (opts.now ?? new Date()).toISOString().replace(/\.\d{3}Z$/, "Z");
  const concepts = render(state);
  const changed: string[] = [];

  for (const [id, c] of concepts) {
    const file = path.join(root, `${id}.md`);
    let old: Frontmatter | null = null;
    let oldText = "";
    try { oldText = await fs.readFile(file, "utf8"); old = parseConcept(oldText).fm; } catch {}
    const keep = { generated: old?.generated, verified: old?.verified };
    const same = old && serializeConcept({ ...c.fm, ...keep }, c.body) === oldText;
    if (same) continue;
    const fm = { ...c.fm, generated: { by: c.by, at: now }, ...(old?.verified ? { verified: old.verified } : {}) };
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, serializeConcept(fm, c.body));
    changed.push(id);
  }

  // Remove concepts this producer wrote earlier that no longer exist.
  for (const dir of MANAGED)
    for (const f of await walk(path.join(root, dir))) {
      if (!f.endsWith(".md") || path.basename(f) === "index.md") continue;
      const id = path.relative(root, f).split(path.sep).join("/").replace(/\.md$/, "");
      if (!concepts.has(id)) { await fs.rm(f); changed.push(id); }
    }

  // Structured extraction kept as an asset next to the original files (provenance).
  await fs.mkdir(path.join(root, "references/cifs"), { recursive: true });
  for (const r of state.courses) {
    const f = path.join(root, `references/cifs/${r.cif.code.toLowerCase()}.json`);
    const text = JSON.stringify(r.cif, null, 2) + "\n";
    let old = "";
    try { old = await fs.readFile(f, "utf8"); } catch {}
    if (old !== text) await fs.writeFile(f, text);
  }

  await writeIndexes(root, concepts, state);
  if (opts.logEntry && changed.length) await appendLog(root, opts.logEntry, now);
  return changed;
}

async function writeIndexes(root: string, concepts: Map<string, Concept>, state: BundleState) {
  const label: Record<string, string> = {
    courses: "Courses", units: "Syllabus units", outcomes: "Course outcomes", topics: "Topics",
    books: "Books", departments: "Departments", classrooms: "Classrooms",
  };
  for (const dir of MANAGED) {
    const ids = [...concepts.keys()].filter((id) => id.startsWith(`${dir}/`)).sort();
    if (!ids.length) continue;
    const lines = ids.map((id) => `- [${concepts.get(id)!.fm.title as string}](${id.slice(dir.length + 1)}.md)`);
    await fs.writeFile(path.join(root, dir, "index.md"), `# ${label[dir]}\n\n${lines.join("\n")}\n`);
  }
  const count = (d: string) => [...concepts.keys()].filter((id) => id.startsWith(`${d}/`)).length;
  const rootIndex = serializeConcept({
    okf_version: "0.3",
    title: "LNMIIT course knowledge",
    description: "Course Information Forms of The LNM Institute of Information Technology as a knowledge graph.",
    license: "Internal use, LNMIIT",
  }, [
    "# LNMIIT course knowledge",
    "",
    `${state.courses.length} courses, ${count("units")} syllabus units, ${count("topics")} topics, ${count("outcomes")} course outcomes and ${count("books")} books.`,
    "",
    "## Sections",
    ...MANAGED.filter((d) => count(d)).map((d) => `- [${label[d]}](${d}/index.md)`),
    "",
    "## How links are read",
    "Links are plain Markdown links. The heading a link sits under names the relationship:",
    "",
    "| Heading | Meaning |",
    "| --- | --- |",
    "| Prerequisites | the course requires the linked course |",
    "| Units | the course is divided into the linked syllabus unit |",
    "| Topics | the unit covers the linked topic |",
    "| Outcomes | the course has the linked outcome |",
    "| Textbooks, Reference books | the course uses the linked book |",
    "| Taught in | the course is taught in the linked classroom |",
    "",
    "Original CIF files and their structured extraction live in `references/cifs/`.",
  ].join("\n"));
  await fs.writeFile(path.join(root, "index.md"), rootIndex);
}

async function appendLog(root: string, entry: string, now: string) {
  const file = path.join(root, "log.md");
  let text = "";
  try { text = await fs.readFile(file, "utf8"); } catch {}
  const day = now.slice(0, 10);
  const head = `## ${day}`;
  if (text.startsWith(`${head}\n\n`)) text = text.replace(`${head}\n\n`, `${head}\n\n- ${entry}\n`);
  else text = `${head}\n\n- ${entry}\n\n${text}`;
  await fs.writeFile(file, text.trimEnd() + "\n");
}
