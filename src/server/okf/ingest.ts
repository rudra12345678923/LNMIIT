import fs from "node:fs/promises";
import path from "node:path";
import { knowledgeDir, slugify } from "./markdown";
import { parseCif, MODEL } from "./parse-cif";
import { readBundle } from "./read";
import { PRODUCER, writeBundle, type ClassroomRecord } from "./write";

// One entry point for every way a CIF arrives: a faculty member sharing it in
// a classroom, the Google Classroom webhook, or the bulk CLI.

export interface IngestInput {
  bytes: Uint8Array;
  filename: string;
  classroom?: { id: string; name: string };
  by?: string; // e.g. faculty email
}

export interface IngestResult {
  isCif: boolean;
  code?: string;
  title?: string;
  extractor?: "claude" | "rules";
  updated?: boolean; // the course already existed
  changed: number; // concepts written
  warnings: string[];
}

let queue: Promise<unknown> = Promise.resolve();
/** Ingests run one at a time so two uploads never write the bundle at once. */
export function ingest(input: IngestInput): Promise<IngestResult> {
  const run = queue.then(() => ingestNow(input));
  queue = run.catch(() => undefined);
  return run;
}

async function ingestNow({ bytes, filename, classroom, by }: IngestInput): Promise<IngestResult> {
  const parsed = await parseCif(bytes, filename);
  if (!parsed.isCif || !parsed.cif) return { isCif: false, changed: 0, warnings: parsed.warnings };
  const cif = parsed.cif;
  const root = knowledgeDir();

  const ext = path.extname(filename).toLowerCase() || ".bin";
  const sourceFile = `references/cifs/${cif.code.toLowerCase()}${ext}`;
  await fs.mkdir(path.join(root, "references/cifs"), { recursive: true });
  await fs.writeFile(path.join(root, sourceFile), bytes);

  const { state } = await readBundle(root);
  const existing = state.courses.find((c) => c.cif.code === cif.code);
  cif.aliases = [...new Set([...(existing?.cif.aliases ?? []), ...cif.aliases])];
  const record = {
    cif,
    sourceFile,
    generatedBy: `${PRODUCER}+${parsed.extractor === "claude" ? MODEL : "rules"}`,
  };
  state.courses = existing ? state.courses.map((c) => (c === existing ? record : c)) : [...state.courses, record];

  if (classroom) {
    let room: ClassroomRecord | undefined = state.classrooms.find((c) => c.id === classroom.id);
    if (!room) state.classrooms.push((room = { id: classroom.id, name: classroom.name, courses: [], shared: [] }));
    room.name = classroom.name;
    if (!room.courses.includes(cif.code)) room.courses.push(cif.code);
    room.shared.push({ file: filename, course: cif.code, at: new Date().toISOString(), ...(by ? { by } : {}) });
  }

  const where = classroom ? ` shared in classroom "${classroom.name}"` : "";
  const changed = await writeBundle(state, {
    logEntry: `${existing ? "Updated" : "Added"} ${cif.code} ${cif.title} from \`${filename}\`${where} (${parsed.extractor === "claude" ? `read by ${MODEL}` : "read by rules"}).`,
  });
  return { isCif: true, code: cif.code, title: cif.title, extractor: parsed.extractor, updated: !!existing, changed: changed.length, warnings: parsed.warnings };
}

/** Record a review: adds a `verified` event to a concept (OKF trust model). */
export async function verifyConcept(id: string, by: string) {
  const { parseConcept, serializeConcept } = await import("./markdown");
  if (!/^[a-z]+\/[a-z0-9-]+$/.test(id)) throw new Error("bad concept id");
  const file = path.join(knowledgeDir(), `${id}.md`);
  const { fm, body } = parseConcept(await fs.readFile(file, "utf8"));
  if (!fm) throw new Error("concept has no frontmatter");
  const at = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const actor = `human:${slugify(by.split("@")[0])}`;
  fm.verified = [...((fm.verified as unknown[]) ?? []), { by: actor, at }];
  await fs.writeFile(file, serializeConcept(fm, body));
}
