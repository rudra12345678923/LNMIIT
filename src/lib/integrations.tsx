"use client";

import { createContext, useContext, useEffect, useState } from "react";

// Connectors, plugins and automations. Plugins and automations are a
// browser-only store for now. Connectors are real when COMPOSIO_API_KEY is set
// (see src/server/composio.ts): the Connectors page then syncs `connected`
// from Composio so plugins and automations see the real status.

export type ConnectorId = "classroom" | "gmail" | "drive" | "calendar" | "erp";

export interface Connector {
  id: ConnectorId;
  name: string;
  description: string;
  reads: string[];
  color: string; // tile background
  soon?: boolean;
}

export const CONNECTORS: Connector[] = [
  {
    id: "classroom",
    name: "Google Classroom",
    description: "Assignments, announcements and materials from every class you're enrolled in.",
    reads: ["Courses and coursework", "Announcements", "Due dates and submission status"],
    color: "bg-[#e6f4ea] text-[#1e8e3e] dark:bg-[#1e8e3e]/15",
  },
  {
    id: "drive",
    name: "Google Drive",
    description: "Slides, PDFs and notes attached to Classroom posts, so they can be summarised.",
    reads: ["Files shared in your classes", "File contents (read only)"],
    color: "bg-[#fef7e0] text-[#b06000] dark:bg-[#f9ab00]/15 dark:text-[#fdd663]",
  },
  {
    id: "gmail",
    name: "Gmail",
    description: "Reads mail from @lnmiit.ac.in senders and can send your plan to your inbox.",
    reads: ["Messages from LNMIIT addresses", "Send email on your behalf"],
    color: "bg-[#fce8e6] text-[#c5221f] dark:bg-[#c5221f]/15 dark:text-[#f28b82]",
  },
  {
    id: "calendar",
    name: "Google Calendar",
    description: "Adds study blocks from your plan to your calendar and avoids your class timings.",
    reads: ["Free / busy times", "Create events"],
    color: "bg-[#e8f0fe] text-[#1967d2] dark:bg-[#1967d2]/15 dark:text-[#8ab4f8]",
  },
  {
    id: "erp",
    name: "LNMIIT ERP",
    description: "Attendance, timetable and exam schedule from the institute portal.",
    reads: ["Timetable", "Attendance", "Exam schedule"],
    color: "bg-sunken text-ink-2",
    soon: true,
  },
];

export interface Plugin {
  id: string;
  name: string;
  description: string;
  builtIn?: boolean;
  needs?: ConnectorId[];
  soon?: boolean;
}

export const PLUGINS: Plugin[] = [
  { id: "cif", name: "CIF Assistant", description: "Answers questions about any course's information form.", builtIn: true },
  { id: "summarizer", name: "Material Summariser", description: "Turns slides and PDFs shared in class into short notes and key points.", needs: ["drive"] },
  { id: "planner", name: "Study Planner", description: "Breaks assignments into to-dos with time estimates and builds a daily schedule.", needs: ["classroom"] },
  { id: "examprep", name: "Exam Prep", description: "Generates practice questions from a course's syllabus units and outcomes." },
  { id: "focus", name: "Focus Sessions", description: "Splits your plan into 25-minute focus blocks with breaks.", needs: ["calendar"] },
  { id: "attendance", name: "Attendance Tracker", description: "Warns you before attendance drops below the required limit.", soon: true },
];

export type TemplateId = "evening-plan" | "morning-brief" | "deadline-alert" | "weekly-review";

export const TEMPLATES: Record<TemplateId, { name: string; description: string; time: string; sources: ConnectorId[] }> = {
  "evening-plan": {
    name: "Evening study plan",
    description: "Summarises everything posted on Google Classroom today and builds tomorrow's to-do list.",
    time: "21:00",
    sources: ["classroom", "drive"],
  },
  "morning-brief": {
    name: "Morning brief",
    description: "Today's classes, what's due, and anything new since last night.",
    time: "07:30",
    sources: ["classroom", "calendar"],
  },
  "deadline-alert": {
    name: "Deadline reminders",
    description: "A nudge for every assignment due in the next 24 hours that you haven't submitted.",
    time: "18:00",
    sources: ["classroom"],
  },
  "weekly-review": {
    name: "Weekly review",
    description: "Sunday recap of the week's material with what to revise before the next quiz.",
    time: "19:00",
    sources: ["classroom", "drive"],
  },
};

export interface Automation {
  id: string;
  template: TemplateId;
  name: string;
  time: string; // HH:mm, local
  days: number[]; // 0 = Sunday
  sources: ConnectorId[];
  deliver: { app: boolean; email: boolean };
  enabled: boolean;
  lastRun?: number;
  createdAt: number;
}

const KEY = "integrations-v1";
const uid = () => Math.random().toString(36).slice(2, 10);

interface State {
  connected: ConnectorId[];
  installed: string[];
  automations: Automation[];
}

function seed(): State {
  const now = Date.now();
  return {
    connected: ["classroom", "drive"],
    installed: ["cif", "summarizer", "planner"],
    automations: [
      {
        id: "evening",
        template: "evening-plan",
        name: TEMPLATES["evening-plan"].name,
        time: "21:00",
        days: [0, 1, 2, 3, 4, 5, 6],
        sources: ["classroom", "drive"],
        deliver: { app: true, email: false },
        enabled: true,
        lastRun: now - 24 * 3600_000,
        createdAt: now - 10 * 24 * 3600_000,
      },
    ],
  };
}

interface Store extends State {
  ready: boolean;
  toggleConnector: (id: ConnectorId) => void;
  /** Real status from Composio: `managed` connectors are replaced by `live`. */
  syncConnected: (managed: ConnectorId[], live: ConnectorId[]) => void;
  togglePlugin: (id: string) => void;
  addAutomation: (a: Omit<Automation, "id" | "createdAt">) => void;
  updateAutomation: (id: string, patch: Partial<Automation>) => void;
  removeAutomation: (id: string) => void;
}

const Ctx = createContext<Store | null>(null);

export function IntegrationsProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>({ connected: [], installed: [], automations: [] });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      setState(raw ? JSON.parse(raw) : seed());
    } catch {
      setState(seed());
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
  }, [state, ready]);

  const toggle = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

  const store: Store = {
    ...state,
    ready,
    toggleConnector: (id) => setState((s) => ({ ...s, connected: toggle(s.connected, id) })),
    syncConnected: (managed, live) =>
      setState((s) => {
        const next = [...s.connected.filter((c) => !managed.includes(c)), ...live];
        const same = next.length === s.connected.length && next.every((c) => s.connected.includes(c));
        return same ? s : { ...s, connected: next };
      }),
    togglePlugin: (id) => setState((s) => ({ ...s, installed: toggle(s.installed, id) })),
    addAutomation: (a) => setState((s) => ({ ...s, automations: [...s.automations, { ...a, id: uid(), createdAt: Date.now() }] })),
    updateAutomation: (id, patch) =>
      setState((s) => ({ ...s, automations: s.automations.map((a) => (a.id === id ? { ...a, ...patch } : a)) })),
    removeAutomation: (id) => setState((s) => ({ ...s, automations: s.automations.filter((a) => a.id !== id) })),
  };

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useIntegrations() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useIntegrations must be used inside <IntegrationsProvider>");
  return v;
}

export const DAY_LABELS = ["S", "M", "T", "W", "T", "F", "S"];

export function formatTime(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function describeDays(days: number[]) {
  if (days.length === 7) return "Every day";
  const s = [...days].sort().join(",");
  if (s === "1,2,3,4,5") return "Weekdays";
  if (s === "0,6") return "Weekends";
  return days.length ? [...days].sort().map((d) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d]).join(", ") : "Never";
}

/** Next time this automation will run, from now. */
export function nextRun(a: Automation, from = new Date()) {
  const [h, m] = a.time.split(":").map(Number);
  for (let i = 0; i < 8; i++) {
    const d = new Date(from);
    d.setDate(d.getDate() + i);
    d.setHours(h, m, 0, 0);
    if (d > from && a.days.includes(d.getDay())) return d;
  }
  return null;
}
