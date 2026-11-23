"use client";

import clsx from "clsx";
import { ArrowRight, BookOpenCheck, BriefcaseBusiness, CalendarDays, Eye, EyeOff, GraduationCap, LineChart, ListChecks, MessageCircle, PenTool, Presentation, Users, type LucideIcon } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { DEMO_EMAILS, useApp } from "@/components/providers";
import { LogoMark } from "@/components/logo";
import { isInstituteEmail } from "@/lib/classrooms";
import type { Role } from "@/lib/types";

// Sign-in page. Students and faculty sign in separately: students with their
// roll-number email (23ucs045@lnmiit.ac.in), faculty with their staff email.
// The role chosen here decides the menus and which data the person sees.
// Passwords are not checked yet; LNMIIT Google sign-in replaces this form
// once there is a backend.

const ROLL_RE = /^\d{2}[a-z]{3}\d{3}@lnmiit\.ac\.in$/i;

const COPY: Record<Role, { title: string; blurb: string; placeholder: string; points: [LucideIcon, string][] }> = {
  student: {
    title: "Student",
    blurb: "Courses, classes and your study plan",
    placeholder: "23ucs045@lnmiit.ac.in",
    points: [
      [MessageCircle, "Ask for any course's CIF, syllabus or textbooks"],
      [CalendarDays, "See the classes and topics your faculty have scheduled"],
      [ListChecks, "Plan your study and keep each subject in its own workspace"],
      [LineChart, "Track your study time and what to revise next"],
    ],
  },
  faculty: {
    title: "Faculty",
    blurb: "Classrooms, teaching and placements",
    placeholder: "firstname.lastname@lnmiit.ac.in",
    points: [
      [Users, "Create classrooms and add your students"],
      [CalendarDays, "Schedule classes and plan the syllabus over the semester"],
      [PenTool, "Generate questions from the syllabus in your own teaching style"],
      [BriefcaseBusiness, "Prepare students for placement drives from past OAs"],
    ],
  },
};

export function LoginPage() {
  const params = useSearchParams();
  const router = useRouter();
  const { signIn, signedIn, ready } = useApp();
  const [role, setRole] = useState<Role>(params.get("as") === "faculty" ? "faculty" : "student");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<{ text: string; fix?: Role } | null>(null);
  const next = params.get("next") || "/";
  const c = COPY[role];

  // Already signed in (for example, the back button): go straight in.
  useEffect(() => {
    if (ready && signedIn && !params.get("as")) router.replace(next);
  }, [ready, signedIn, params, router, next]);

  function pick(r: Role) {
    setRole(r);
    setError(null);
    if (email && (ROLL_RE.test(email) ? r === "faculty" : r === "student")) setEmail("");
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const v = email.trim().toLowerCase();
    if (!isInstituteEmail(v)) return setError({ text: "Use your @lnmiit.ac.in email." });
    if (role === "student" && !ROLL_RE.test(v))
      return setError({ text: "Students sign in with their roll-number email, like 23ucs045@lnmiit.ac.in.", fix: "faculty" });
    if (role === "faculty" && ROLL_RE.test(v))
      return setError({ text: "That is a student roll-number email.", fix: "student" });
    if (password.length < 6) return setError({ text: "Enter your password (at least 6 characters)." });
    signIn(v, role);
    router.replace(next);
  }

  return (
    <div className="flex min-h-dvh bg-canvas p-0 lg:p-3">
      {/* brand side */}
      <aside className="relative hidden w-[46%] max-w-[620px] flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-[#1b9ad8] via-[#1689c4] to-[#0f6ea3] p-10 text-white lg:flex">
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 size-[420px] rounded-full bg-white/10" />
        <div aria-hidden className="pointer-events-none absolute -bottom-40 -left-20 size-[460px] rounded-full bg-[#f26a35]/20 blur-2xl" />
        <div className="relative">
          <span className="inline-flex items-start gap-1">
            <span className="text-[30px] font-semibold leading-none tracking-[0.01em]">LNMIIT</span>
            <LogoMark size={17} className="-mt-0.5" />
          </span>
          <p className="mt-2 text-[13px] text-white/80">The LNM Institute of Information Technology, Jaipur</p>
        </div>

        <div className="relative" key={role}>
          <p className="text-[13px] font-medium uppercase tracking-[0.12em] text-white/70">For {role === "student" ? "students" : "faculty"}</p>
          <h2 className="mt-3 max-w-[16ch] font-display text-[38px] font-semibold leading-[1.1] tracking-[-0.02em]">
            {role === "student" ? "Everything for your semester, in one place." : "Less admin, more teaching."}
          </h2>
          <ul className="mt-8 space-y-4">
            {c.points.map(([Icon, text], i) => (
              <li key={text} className="flex items-start gap-3 animate-rise" style={{ animationDelay: `${i * 60}ms` }}>
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/15"><Icon className="size-[18px]" /></span>
                <span className="pt-1.5 text-[15px] leading-snug text-white/95">{text}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-[12.5px] text-white/70">Only @lnmiit.ac.in accounts can sign in.</p>
      </aside>

      {/* form side */}
      <main className="flex flex-1 items-center justify-center px-5 py-10">
        <div className="w-full max-w-[420px] animate-rise">
          <span className="inline-flex items-start gap-1 lg:hidden">
            <span className="text-[26px] font-semibold leading-none text-brand">LNMIIT</span>
            <LogoMark size={15} className="-mt-0.5" />
          </span>
          <h1 className="mt-6 font-display text-[30px] font-semibold tracking-[-0.02em] text-ink lg:mt-0">Sign in</h1>
          <p className="mt-1.5 text-[14.5px] text-ink-2">Choose how you use LNMIIT.</p>

          <div role="radiogroup" aria-label="I am" className="mt-6 grid grid-cols-2 gap-3">
            {(["student", "faculty"] as const).map((r) => {
              const Icon = r === "student" ? GraduationCap : Presentation;
              const on = role === r;
              return (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => pick(r)}
                  className={clsx(
                    "rounded-2xl border p-4 text-left transition-all",
                    on ? "border-brand bg-brand-soft shadow-[0_0_0_3px_rgba(27,154,216,0.15)]" : "border-line-strong bg-surface hover:border-brand/50",
                  )}
                >
                  <span className={clsx("grid size-9 place-items-center rounded-xl", on ? "bg-brand text-white" : "bg-sunken text-ink-2")}>
                    <Icon className="size-[18px]" />
                  </span>
                  <span className="mt-3 block text-[15px] font-semibold text-ink">{COPY[r].title}</span>
                  <span className="mt-0.5 block text-[12.5px] leading-snug text-muted">{COPY[r].blurb}</span>
                </button>
              );
            })}
          </div>

          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            <label className="block">
              <span className="text-[13px] font-medium text-ink-2">{role === "student" ? "Roll-number email" : "Staff email"}</span>
              <input
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setError(null); }}
                placeholder={c.placeholder}
                className="mt-1.5 h-11 w-full rounded-xl border border-line-strong bg-surface px-3.5 text-[14.5px] text-ink outline-none placeholder:text-muted focus:border-brand focus:ring-4 focus:ring-brand/15"
              />
            </label>
            <label className="block">
              <span className="text-[13px] font-medium text-ink-2">Password</span>
              <span className="relative mt-1.5 block">
                <input
                  type={show ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setError(null); }}
                  className="h-11 w-full rounded-xl border border-line-strong bg-surface px-3.5 pr-11 text-[14.5px] text-ink outline-none focus:border-brand focus:ring-4 focus:ring-brand/15"
                />
                <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-1.5 top-1.5 grid size-8 place-items-center rounded-lg text-muted hover:bg-sunken hover:text-ink">
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </span>
            </label>

            {error && (
              <p role="alert" className="rounded-xl bg-orange/10 px-3.5 py-2.5 text-[13px] text-orange">
                {error.text}{" "}
                {error.fix && (
                  <button type="button" onClick={() => pick(error.fix!)} className="font-medium underline underline-offset-2">
                    Sign in as {error.fix === "faculty" ? "faculty" : "a student"} instead
                  </button>
                )}
              </p>
            )}

            <button type="submit" className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand text-[14.5px] font-medium text-white transition-colors hover:bg-brand-ink">
              Sign in as {role === "student" ? "student" : "faculty"} <ArrowRight className="size-4" />
            </button>
          </form>

          <div className="my-5 flex items-center gap-3 text-[12px] text-muted">
            <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
          </div>
          <button disabled className="flex h-11 w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-line-strong bg-surface text-[14px] font-medium text-muted">
            <BookOpenCheck className="size-4" /> Continue with LNMIIT Google <span className="rounded-full bg-sunken px-2 py-0.5 font-mono text-[10.5px]">Soon</span>
          </button>

          <div className="mt-6 rounded-xl border border-dashed border-line-strong px-4 py-3 text-[12.5px] leading-relaxed text-ink-2">
            Demo sign-in: passwords are not checked yet.{" "}
            <button type="button" className="font-medium text-brand-ink underline underline-offset-2" onClick={() => { setEmail(DEMO_EMAILS[role]); setPassword("demo1234"); setError(null); }}>
              Use the demo {role} account
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
