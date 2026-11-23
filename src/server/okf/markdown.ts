import path from "node:path";
import YAML from "yaml";

// Small helpers for OKF concept files: YAML 1.2 frontmatter + CommonMark body.

export type Frontmatter = Record<string, unknown>;

export function knowledgeDir() {
  return path.resolve(process.env.KNOWLEDGE_DIR ?? path.join(process.cwd(), "knowledge"));
}

export function slugify(s: string) {
  return s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "untitled";
}

export function parseConcept(text: string): { fm: Frontmatter | null; body: string; error?: string } {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { fm: null, body: text };
  try {
    const fm = YAML.parse(m[1], { version: "1.2" });
    if (fm === null || typeof fm !== "object" || Array.isArray(fm)) return { fm: null, body: m[2], error: "frontmatter is not a mapping" };
    return { fm: fm as Frontmatter, body: m[2] };
  } catch (e) {
    return { fm: null, body: m[2], error: `frontmatter does not parse: ${(e as Error).message.split("\n")[0]}` };
  }
}

export function serializeConcept(fm: Frontmatter, body: string) {
  const clean = Object.fromEntries(Object.entries(fm).filter(([, v]) => v !== undefined && !(Array.isArray(v) && v.length === 0)));
  const y = YAML.stringify(clean, { version: "1.2", lineWidth: 0 }).trimEnd();
  return `---\n${y}\n---\n\n${body.trim()}\n`;
}

/** Markdown link to another concept, by concept ID, resolved from the bundle root. */
export const link = (text: string, id: string) => `[${text.replace(/([[\]])/g, "\\$1")}](/${id}.md)`;

/** Split a body into "## Heading" sections. Text before the first "##" is under "". */
export function sections(body: string) {
  const out = new Map<string, string[]>();
  let current = "";
  out.set(current, []);
  for (const line of body.split(/\r?\n/)) {
    const h = line.match(/^##\s+(.*?)\s*#*$/);
    if (h) {
      current = h[1].trim();
      out.set(current, []);
    } else out.get(current)!.push(line);
  }
  return out;
}

export const bullets = (lines: string[] = []) =>
  lines.map((l) => l.match(/^\s*(?:[-*+]|\d+[.)])\s+(.*)$/)?.[1]).filter((x): x is string => !!x);

const LINK_RE = /(!?)\[((?:\\.|[^\]\\])*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;

export function linksIn(text: string) {
  const out: { text: string; href: string }[] = [];
  for (const m of text.matchAll(LINK_RE)) {
    if (m[1]) continue; // image
    out.push({ text: m[2].replace(/\\([[\]])/g, "$1"), href: m[3] });
  }
  return out;
}

/** Strip Markdown links, emphasis and footnote refs to plain text. */
export const plain = (s: string) =>
  s.replace(LINK_RE, (_m, img, t) => (img ? "" : t)).replace(/\[\^[^\]]+\]/g, "").replace(/[*_`]/g, "").trim();

/** Resolve a link target to a concept ID (or null for external links / non-Markdown assets). */
export function resolveLink(fromId: string, href: string): string | null {
  if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("#")) return null;
  const clean = decodeURIComponent(href.split("#")[0].split("?")[0]);
  if (!clean.endsWith(".md")) return null;
  const joined = clean.startsWith("/") ? clean.slice(1) : path.posix.join(path.posix.dirname(fromId), clean);
  const norm = path.posix.normalize(joined);
  if (norm.startsWith("..")) return null;
  return norm.replace(/\.md$/, "");
}

export function table(lines: string[] = []) {
  const rows = lines.filter((l) => l.trim().startsWith("|")).map((l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));
  return rows.filter((r) => !r.every((c) => /^:?-{2,}:?$/.test(c))).slice(1); // drop header + delimiter
}
