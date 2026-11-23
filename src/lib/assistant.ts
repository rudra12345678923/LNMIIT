import { allCourses, getCif } from "@/lib/knowledge";
import { coursesCoveringTopic, coursesUsingBook, overlap, prerequisiteChain, unlocks } from "@/lib/graph-query";
import { findCourses, normalize } from "@/lib/search";
import { matchFaculty } from "@/lib/faculty";
import { DEPARTMENTS, type ChatMessage, type CifSection, type Department, type Role } from "@/lib/types";

// The assistant "brain". Today it is a rule-based engine over the local CIF
// data so the UI works fully offline. Its signature is async on purpose: later
// this function can call a real backend (e.g. an LLM with retrieval over the
// official CIF PDFs) without any change to the chat UI.

type Reply = Omit<ChatMessage, "id" | "role" | "createdAt">;

const SECTION_KEYWORDS: [CifSection, RegExp][] = [
  ["syllabus", /\b(syllabus|units?|topics?|modules?|contents?|chapters?)\b/],
  ["evaluation", /\b(evaluation|marks|grading|weightage|exam|exams|assessment|mid ?sem|end ?sem|scheme)\b/],
  ["books", /\b(books?|textbooks?|references?|reading|material)\b/],
  ["outcomes", /\b(outcomes?|cos?|objectives?|learning)\b/],
];

const PREREQ = /\b(prereq|prerequisites?|pre requisites?|before taking|before|need to know)\b/;
const CREDITS = /\b(credits?|ltp|l t p|hours)\b/;

export function starterPrompts(role: Role): string[] {
  return role === "faculty"
    ? [
        "Show the CIF of Software Engineering",
        "Which CIFs need review?",
        "Evaluation scheme of Digital Signal Processing",
        "List all CSE courses",
      ]
    : [
        "Give me the CIF of Data Structures",
        "What's the syllabus of Deep Learning?",
        "Which courses cover Fourier transform?",
        "I'm interested in machine learning, who can guide me?",
      ];
}

export async function respond(input: string, role: Role): Promise<Reply> {
  const CIFS = allCourses();
  const q = normalize(input);

  if (!q) return { text: "Ask me about any course, for example “give me the CIF of Wireless Communication”." };

  if (/^(hi|hello|hey|namaste|yo|hii+)\b/.test(q) && q.split(" ").length <= 3) {
    return {
      text: `Hi! I can pull up the **Course Information Form** for any course. Try asking for a CIF by course name, short name (like “DSA” or “DSP”) or code.`,
      suggestions: starterPrompts(role),
    };
  }

  if (/\b(help|what can you do)\b/.test(q)) {
    return {
      text:
        "Here's what I can do right now:\n• Show the full CIF of a course\n• Jump to a section: syllabus, outcomes, evaluation scheme, textbooks\n• Trace the full prerequisite chain, or what a course leads to\n• Find which courses cover a topic or use a book\n• Compare two courses\n• List courses by department or semester",
      suggestions: starterPrompts(role),
    };
  }

  // Faculty: review queue
  if (/\b(need|needs|pending|outdated)\b.*\breview\b|\breview\b.*\b(pending|queue)\b|\bdrafts?\b/.test(q)) {
    const pending = CIFS.filter((c) => c.status !== "Published");
    return {
      text: pending.length
        ? `${pending.length} CIFs are not yet published or need review:`
        : "All CIFs are published and up to date.",
      courses: pending.map((c) => c.code),
    };
  }

  // Listing by semester
  const sem = q.match(/\b(?:sem|semester)\s*(\d)\b|\b(\d)(?:st|nd|rd|th)\s*(?:sem|semester)\b/);
  if (sem) {
    const n = Number(sem[1] ?? sem[2]);
    const list = CIFS.filter((c) => c.semester === n);
    return {
      text: list.length ? `Here are the courses offered in semester ${n}:` : `I don't have any CIFs for semester ${n} yet.`,
      courses: list.map((c) => c.code),
    };
  }

  // Listing by department
  const dept = (Object.keys(DEPARTMENTS) as Department[]).find((d) =>
    new RegExp(`\\b${d.toLowerCase()}\\b`).test(q),
  );
  const wantsList = /\b(list|all|courses|subjects|show courses)\b/.test(q);
  if (dept && wantsList && !findCourses(input, 1).some((r) => r.score >= 50)) {
    const list = CIFS.filter((c) => c.department === dept);
    return { text: `Courses from ${DEPARTMENTS[dept]}:`, courses: list.map((c) => c.code) };
  }
  if (/\b(list|all)\b.*\b(courses|subjects|cifs?)\b/.test(q)) {
    return { text: `I currently have ${CIFS.length} CIFs. Pick one to open it:`, courses: CIFS.map((c) => c.code) };
  }

  // ---- Research interests -> faculty who can mentor ----
  const interest = interestIn(input);
  if (interest) {
    const found = matchFaculty(interest, 5);
    if (found.length)
      return {
        text: role === "student"
          ? `These faculty work on **${interest}**. Tap “I'm interested” on anyone you'd like to learn from. They get a notification, and once they accept you can share files and track progress together.`
          : `Faculty whose research covers **${interest}**:`,
        mentors: { interest, matches: found.map((m) => ({ id: m.faculty.id, matched: m.matched })) },
        suggestions: role === "student" ? ["Show all my mentor requests"] : undefined,
      };
    return { text: `I couldn't find faculty who list **${interest}** as a research area. Try a broader word, or browse everyone on the Find a mentor page.` };
  }
  if (/(my )?mentor requests?|my mentors?/.test(q)) {
    return { text: "Your requests and mentors are on the **Find a mentor** page (left menu). Faculty reply there, and you get a notification on the bell." };
  }

  const matches = findCourses(input);
  const strong = matches.filter((m) => m.score >= 50);

  // ---- Answers from the knowledge graph ----
  const askTopic = /\bwhich (courses?|subjects?)\b.*\b(cover|covers|teach|teaches|include|includes)\b/.test(q);
  if (askTopic || (/\b(cover|covers|covered|teach|teaches|taught|learn|study)\b/.test(q) && !strong.length)) {
    const hits = coursesCoveringTopic(input);
    if (hits.length) {
      const codes = [...new Set(hits.map((h) => h.code))];
      const lines = hits.slice(0, 8).map((h) => `• **${h.topic}**: ${getCif(h.code)?.title} (${h.code}), unit “${h.unit}”`);
      return { text: `Found in ${codes.length === 1 ? "1 course" : `${codes.length} courses`}:\n${lines.join("\n")}`, courses: codes };
    }
    if (askTopic)
      return { text: "No course in the knowledge graph has that as a syllabus topic. Try a broader or differently worded topic, or ask for a course's syllabus." };
  }
  if (/\b(use|uses|used|using|prescribe|prescribed)\b|\bwhich courses?\b.*\bbooks?\b/.test(q)) {
    const books = coursesUsingBook(input).filter((b) => b.courses.length);
    if (books.length) {
      const lines = books.map((b) => `• **${b.book}**: ${b.courses.map((c) => `${c.code} (${c.role})`).join(", ")}`);
      return { text: `Here's where that book is used:\n${lines.join("\n")}`, courses: [...new Set(books.flatMap((b) => b.courses.map((c) => c.code)))] };
    }
  }
  if (/\b(related|relate|connection|connected|overlap|common|similar|compare|vs|versus)\b/.test(q) && strong.length >= 2) {
    const [a, b] = [strong[0].cif, strong[1].cif];
    const o = overlap(a, b);
    const parts = [
      o.aRequiresB ? `**${a.title}** lists **${b.title}** as a prerequisite.` : o.bRequiresA ? `**${b.title}** lists **${a.title}** as a prerequisite.` : "Neither is a prerequisite of the other.",
      o.topics.length ? `Shared topics: ${o.topics.join(", ")}.` : "They don't share any syllabus topics.",
      o.books.length ? `Shared books: ${o.books.join(", ")}.` : "",
    ];
    return { text: parts.filter(Boolean).join("\n"), courses: [a.code, b.code] };
  }
  if (/\b(unlock|unlocks|leads? to|after|next|opens?|depends? on it)\b/.test(q) && strong.length) {
    const cif = strong[0].cif;
    const next = unlocks(cif);
    return {
      text: next.length ? `**${cif.title}** is a prerequisite for ${next.length === 1 ? "this course" : `these ${next.length} courses`}:` : `No course in the graph lists **${cif.title}** as a prerequisite yet.`,
      courses: next,
    };
  }

  if (!matches.length) {
    return {
      text: "I couldn't find a course matching that. Try the course name, a short name like “OS”, or the course code.",
      suggestions: ["List all courses", ...starterPrompts(role).slice(0, 2)],
    };
  }

  const [best, second] = matches;
  // Ambiguous: two close matches and no clear winner
  if (second && best.score < 50 && best.score - second.score < 5) {
    return {
      text: "I found a few courses that could match. Which one did you mean?",
      courses: matches.slice(0, 4).map((m) => m.cif.code),
    };
  }

  const cif = best.cif;
  if (PREREQ.test(q)) {
    if (!cif.prerequisites.length) return { text: `**${cif.title}** has no formal prerequisites.`, cif: cif.code, focus: "overview" };
    const { layers, unlinked } = prerequisiteChain(cif);
    const name = (code: string) => `${getCif(code)?.title} (${code})`;
    const lines = layers.map((l, i) => `${i === 0 ? "• Directly" : `• Before that`}: ${l.map(name).join(", ")}`);
    if (unlinked.length) lines.push(`• Also listed in the CIF: ${unlinked.join(", ")}`);
    return {
      text: `To take **${cif.title}** (${cif.code}) you need:\n${lines.join("\n")}`,
      courses: layers.flat(),
    };
  }
  if (CREDITS.test(q)) {
    const { L, T, P, C } = cif.credits;
    return {
      text: `**${cif.title}** is a ${C}-credit course (L-T-P: ${L}-${T}-${P}).`,
      cif: cif.code,
      focus: "overview",
    };
  }

  const section = SECTION_KEYWORDS.find(([, re]) => re.test(q))?.[0];
  if (section) {
    const label: Record<CifSection, string> = {
      overview: "overview",
      syllabus: "syllabus",
      evaluation: "evaluation scheme",
      books: "textbooks and references",
      outcomes: "course outcomes",
    };
    return { text: `Here's the ${label[section]} for **${cif.title}** (${cif.code}).`, cif: cif.code, focus: section };
  }

  return { text: `Here's the Course Information Form for **${cif.title}** (${cif.code}).`, cif: cif.code, focus: "overview" };
}

/** "I'm interested in computer vision, who can guide me?" -> "computer vision". */
export function interestIn(input: string): string | null {
  const t = input.toLowerCase().replace(/[’']/g, "'");
  const cue = /\b(interest(?:ed)? in|passionate about|curious about|want to (?:work|research|do research|learn more|explore)(?: on| in| about)?|research (?:in|on)|project (?:in|on)|mentor(?:ship)? (?:in|for|on)|guide me (?:in|on|for)|(?:faculty|professors?|teachers?) (?:work|works|working|who work|doing research|researching|research) (?:on|in)|professors? (?:working|who work|researching) (?:on|in)|who (?:works?|researches|does research) (?:on|in))\s+(.+)/;
  const m = t.match(cue);
  if (!m) return null;
  const rest = m[2]
    .split(/[,?.!;]|\bwho\b|\bwhich\b|\bcan\b|\bplease\b|\band (?:want|would|need)\b|\bat lnmiit\b/)[0]
    .replace(/^(the|a|an|doing|working on|field of|area of)\s+/, "")
    .trim();
  return rest.length >= 2 && rest.split(" ").length <= 8 ? rest : null;
}
