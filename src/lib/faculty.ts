import directory from "../../data/faculty/faculty.json";

// LNMIIT faculty and their research areas, from the institute's faculty
// directory (data/faculty). Used to suggest mentors for a student's interest.

export interface Faculty {
  id: string;
  name: string;
  designation: string;
  department: string;
  dept: string;
  areas: string[];
}

export const FACULTY: Faculty[] = directory.faculty;
export const getFaculty = (id: string) => FACULTY.find((f) => f.id === id);

// Words students use, mapped to the words the directory uses.
const SYNONYMS: Record<string, string[]> = {
  ai: ["artificial intelligence"],
  ml: ["machine learning"],
  dl: ["deep learning"],
  nlp: ["natural language processing", "language"],
  cv: ["computer vision", "image"],
  "computer vision": ["image processing", "vision", "image"],
  iot: ["internet of things", "sensor"],
  security: ["cybersecurity", "cyber security", "cryptography", "privacy", "forensics"],
  cybersecurity: ["security", "cryptography", "privacy"],
  crypto: ["cryptography", "cryptology"],
  blockchain: ["blockchain", "distributed ledger", "cryptography"],
  robotics: ["robot", "automation", "mechatronics"],
  "data science": ["data analytics", "data mining", "machine learning", "big data"],
  "web development": ["software engineering", "web"],
  "software engineering": ["software", "testing"],
  networks: ["networking", "wireless", "network"],
  "5g": ["5g", "6g", "wireless", "mimo"],
  vlsi: ["vlsi", "chip", "circuit", "semiconductor"],
  embedded: ["embedded", "microcontroller", "fpga"],
  quantum: ["quantum"],
  cloud: ["cloud", "distributed", "edge"],
  llm: ["large language model", "natural language processing", "generative"],
  genai: ["generative", "large language model", "deep learning"],
  "signal processing": ["signal", "speech", "audio"],
  finance: ["finance", "financial", "option pricing"],
  energy: ["energy", "solar", "battery", "renewable"],
  healthcare: ["medical", "health", "biomedical", "bio"],
  economics: ["economics", "economic"],
  psychology: ["psychology", "cognitive"],
  literature: ["literature", "literary", "cultural"],
};

const STOP = new Set(["and", "in", "of", "the", "for", "on", "to", "a", "an", "with", "i", "am", "have", "interest", "interested", "want", "research", "area", "field", "my", "me", "work", "working", "like", "would", "do", "is", "it", "who", "which", "faculty", "professor", "mentor", "guide", "processing", "computing", "computation", "computational", "system", "systems", "based", "design", "analysis", "application", "applications", "method", "methods", "technology", "technologies", "engineering", "science"]);
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9+#/ ]+/g, " ").replace(/\s+/g, " ").trim();
const words = (s: string) => norm(s).split(" ").filter((w) => w.length > 1 && !STOP.has(w));
const stem = (w: string) => w.replace(/(ing|ers|er|es|s|al)$/, "");

export interface FacultyMatch { faculty: Faculty; score: number; matched: string[] }

/** Faculty whose research areas fit an interest, best first. */
export function matchFaculty(interest: string, limit = 8): FacultyMatch[] {
  const q = norm(interest);
  if (!q) return [];
  const phrases = new Set<string>([q]);
  for (const [k, vs] of Object.entries(SYNONYMS)) if (new RegExp(`\\b${k}\\b`).test(q)) vs.forEach((v) => phrases.add(v));
  const qStems = new Set([...phrases].flatMap(words).map(stem));
  const out: FacultyMatch[] = [];
  for (const f of FACULTY) {
    const scores: number[] = [];
    const matched: string[] = [];
    for (const area of f.areas) {
      const a = norm(area);
      let s = 0;
      for (const p of phrases) if (p.length > 2 && (a.includes(p) || (p.length > 4 && p.includes(a)))) s = Math.max(s, p === q ? 10 : 7);
      const aStems = words(area).map(stem);
      const hit = aStems.filter((w) => qStems.has(w)).length;
      if (hit) s = Math.max(s, Math.min(6, hit * 3));
      if (s) { scores.push(s); matched.push(area); }
    }
    // The best-fitting area counts most; extra related areas add a little.
    scores.sort((a, b) => b - a);
    const score = scores.length ? scores[0] * 2 + scores.slice(1, 4).reduce((a, b) => a + b, 0) * 0.5 : 0;
    if (score) out.push({ faculty: f, score, matched: matched.sort((a, b) => Number(norm(b).includes(q)) - Number(norm(a).includes(q))) });
  }
  return out.sort((a, b) => b.score - a.score || a.faculty.name.localeCompare(b.faculty.name)).slice(0, limit);
}

export const INTEREST_IDEAS = ["Machine learning", "Computer vision", "Natural language processing", "Cybersecurity", "Cryptography", "Internet of Things", "VLSI design", "5G and wireless", "Robotics", "Software engineering", "Quantum", "Renewable energy"];
