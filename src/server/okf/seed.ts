import fs from "node:fs/promises";
import path from "node:path";
import type { CIF } from "@/lib/types";
import { knowledgeDir } from "./markdown";
import { readBundle } from "./read";
import { PRODUCER, writeBundle, type BundleState } from "./write";

// Builds the bundle from LNMIIT's real CIFs: data/cifs/cifs.json holds the
// structured extraction of each form and data/cifs/<code>.pdf its original
// pages, cut out of the merged PDF the department shared.

const DATA = path.join(process.cwd(), "data/cifs");
export const SEED_ACTOR = `process:${PRODUCER}+claude-opus-5-5`;
const SAMPLE_ACTOR = "process:sample-seed";

interface Entry { cif: CIF; sourcePages: string; note: string | null }

export const DEMO_CLASSROOMS = [
  { id: "se-a", name: "Software Engineering", courses: ["CS311"], shared: [] },
  { id: "dsa-b", name: "Data Structures and Algorithms", courses: ["CS121"], shared: [] },
];

/** True when the bundle holds nothing but the old sample CIFs. */
export const onlySamples = (s: BundleState) => s.courses.length > 0 && s.courses.every((c) => c.generatedBy === SAMPLE_ACTOR);

/** Adds the real CIFs, replacing the old sample courses and demo classrooms if they are there. */
export async function seedCifs() {
  const entries: Entry[] = JSON.parse(await fs.readFile(path.join(DATA, "cifs.json"), "utf8"));
  const root = knowledgeDir();
  const { state } = await readBundle(root);
  const samples = new Set(state.courses.filter((c) => c.generatedBy === SAMPLE_ACTOR).map((c) => c.cif.code));
  state.courses = state.courses.filter((c) => !samples.has(c.cif.code));
  for (const code of samples) await fs.rm(path.join(root, `references/cifs/${code.toLowerCase()}.json`), { force: true });
  state.classrooms = state.classrooms.filter((r) => !(r.courses.every((c) => samples.has(c)) && !r.shared.length));

  await fs.mkdir(path.join(root, "references/cifs"), { recursive: true });
  const have = new Set(state.courses.map((c) => c.cif.code));
  let added = 0;
  for (const { cif } of entries) {
    if (have.has(cif.code)) continue;
    const sourceFile = `references/cifs/${cif.code.toLowerCase()}.pdf`;
    await fs.copyFile(path.join(DATA, `${cif.code.toLowerCase()}.pdf`), path.join(root, sourceFile)).catch(() => {});
    state.courses.push({ cif, generatedBy: SEED_ACTOR, sourceFile });
    added++;
  }
  for (const r of DEMO_CLASSROOMS) if (!state.classrooms.some((c) => c.id === r.id)) state.classrooms.push(r);
  const removed = samples.size ? ` Removed ${samples.size} sample CIFs.` : "";
  return writeBundle(state, { logEntry: `Imported ${added} LNMIIT CIFs from the department's merged PDF.${removed}` });
}
