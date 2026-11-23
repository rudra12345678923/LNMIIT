// Bulk-ingest CIF files into the knowledge graph.
// Usage: npm run ingest -- path/to/cifs/*.pdf  [--classroom os-a "Operating Systems A"]
import fs from "node:fs/promises";
import path from "node:path";
import { ingest } from "../src/server/okf/ingest";

async function main() {
  const args = process.argv.slice(2);
  let classroom: { id: string; name: string } | undefined;
  const ci = args.indexOf("--classroom");
  if (ci >= 0) { classroom = { id: args[ci + 1], name: args[ci + 2] ?? args[ci + 1] }; args.splice(ci, 3); }
  const files: string[] = [];
  for (const a of args) {
    const st = await fs.stat(a);
    if (st.isDirectory()) for (const f of await fs.readdir(a)) { if (/\.(pdf|docx|txt|md)$/i.test(f)) files.push(path.join(a, f)); }
    else files.push(a);
  }
  if (!files.length) { console.log("Usage: npm run ingest -- <files or folder>"); return; }
  if (!process.env.ANTHROPIC_API_KEY) console.log("Note: ANTHROPIC_API_KEY is not set, using the rule-based reader.\n");
  for (const f of files) {
    try {
      const r = await ingest({ bytes: await fs.readFile(f), filename: path.basename(f), classroom });
      console.log(r.isCif ? `✓ ${path.basename(f)} → ${r.code} ${r.title} (${r.changed} concepts)${r.warnings.length ? `\n    ${r.warnings.join("\n    ")}` : ""}` : `· ${path.basename(f)}: not a CIF, skipped`);
    } catch (e) {
      console.log(`✗ ${path.basename(f)}: ${(e as Error).message}`);
    }
  }
}
main();
