"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { Role } from "@/lib/types";
import { ClassroomsProvider } from "@/lib/classrooms";
import { AcademicsProvider } from "@/lib/academics";
import { MentoringProvider } from "@/lib/mentoring";
import { AccreditationProvider } from "@/lib/accreditation";
import { AttendanceProvider } from "@/lib/attendance";
import { TutorProvider } from "@/lib/tutor";
import { IntegrationsProvider } from "@/lib/integrations";
import { ConnectorSync } from "@/lib/connections";
import { KnowledgeProvider, type Knowledge } from "@/lib/knowledge";

interface Session { email: string; role: Role; at: number }

interface AppState {
  /** Role and email come from the sign-in page. */
  role: Role;
  email: string;
  signedIn: boolean;
  /** false until the saved session has been read from the browser. */
  ready: boolean;
  signIn: (email: string, role: Role) => void;
  signOut: () => void;
  /** Sends the person to the sign-in page for the other role. */
  setRole: (r: Role) => void;
  dark: boolean;
  toggleDark: () => void;
}

export const DEMO_EMAILS: Record<Role, string> = {
  student: "23ucs045@lnmiit.ac.in",
  faculty: "faculty.demo@lnmiit.ac.in",
};

const SESSION_KEY = "session";
/** Set by a deliberate sign-out, so the shell does not add "?next=" to the sign-in link. */
export const signOutState = { onPurpose: false };
const Ctx = createContext<AppState | null>(null);

export function Providers({ children, knowledge }: { children: React.ReactNode; knowledge: Knowledge }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      const s = raw ? (JSON.parse(raw) as Session) : null;
      if (s && (s.role === "student" || s.role === "faculty") && s.email) setSession(s);
    } catch {}
    setReady(true);
  }, []);

  const signIn = useCallback((email: string, role: Role) => {
    signOutState.onPurpose = false;
    const s = { email: email.trim().toLowerCase(), role, at: Date.now() };
    setSession(s);
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch {}
  }, []);

  const signOut = useCallback(() => {
    signOutState.onPurpose = true;
    setSession(null);
    try { localStorage.removeItem(SESSION_KEY); } catch {}
  }, []);

  const setRole = useCallback((r: Role) => {
    signOut();
    window.location.assign(`/login?as=${r}`);
  }, [signOut]);

  const toggleDark = useCallback(() => {
    setDark((d) => {
      const next = !d;
      document.documentElement.classList.toggle("dark", next);
      try { localStorage.setItem("theme", next ? "dark" : "light"); } catch {}
      return next;
    });
  }, []);

  const role = session?.role ?? "student";
  const email = session?.email ?? DEMO_EMAILS[role];

  return (
    <Ctx.Provider value={{ role, email, signedIn: !!session, ready, signIn, signOut, setRole, dark, toggleDark }}>
      <KnowledgeProvider initial={knowledge}>
        <ClassroomsProvider>
          <AcademicsProvider>
            <AttendanceProvider>
              <AccreditationProvider>
                <TutorProvider>
                  <MentoringProvider>
                    <IntegrationsProvider>
                      <ConnectorSync />
                      {children}
                    </IntegrationsProvider>
                  </MentoringProvider>
                </TutorProvider>
              </AccreditationProvider>
            </AttendanceProvider>
          </AcademicsProvider>
        </ClassroomsProvider>
      </KnowledgeProvider>
    </Ctx.Provider>
  );
}

export function useApp() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp must be used inside <Providers>");
  return v;
}
