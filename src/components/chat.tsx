"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowUp, BookMarked, CalendarRange, FileText, ListTree } from "lucide-react";
import { useApp } from "@/components/providers";
import { CifCard, CourseRow } from "@/components/cif";
import { LogoMark } from "@/components/logo";
import { getCif, useCourses } from "@/lib/knowledge";
import { getFaculty } from "@/lib/faculty";
import { FacultyCard } from "@/components/mentor-cards";
import Link from "next/link";
import { respond, starterPrompts } from "@/lib/assistant";
import type { ChatMessage } from "@/lib/types";

const STORAGE_KEY = "chat-history-v1";
const uid = () => Math.random().toString(36).slice(2, 10);

export function Chat() {
  const { role } = useApp();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [thinking, setThinking] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const params = useSearchParams();
  const router = useRouter();
  const handledQ = useRef(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setMessages(JSON.parse(raw));
    } catch {}
  }, []);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-60))); } catch {}
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, thinking]);

  // Deep links such as /?q=syllabus of OS
  useEffect(() => {
    const q = params.get("q");
    if (q && !handledQ.current) {
      handledQ.current = true;
      router.replace("/");
      send(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  async function send(text: string) {
    const t = text.trim();
    if (!t || thinking) return;
    setMessages((m) => [...m, { id: uid(), role: "user", text: t, createdAt: Date.now() }]);
    setThinking(true);
    const [reply] = await Promise.all([respond(t, role), new Promise((r) => setTimeout(r, 450))]);
    setMessages((m) => [...m, { id: uid(), role: "assistant", createdAt: Date.now(), ...reply }]);
    setThinking(false);
  }

  if (messages.length === 0) return <Welcome role={role} onSend={send} />;

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
        <div className="mx-auto max-w-[760px] px-5 pb-10 pt-6 sm:px-8">
          <div className="no-print flex justify-end">
            <button onClick={() => setMessages([])} className="rounded-full border border-line px-3 py-1.5 text-[12.5px] font-medium text-ink-2 hover:bg-sunken">
              New conversation
            </button>
          </div>
          <div className="mt-4 space-y-8">
            {messages.map((m) => <Message key={m.id} m={m} onSend={send} />)}
            {thinking && (
              <p className="text-[14px] text-muted">
                Looking through course forms <span className="caret" />
              </p>
            )}
          </div>
          <div ref={endRef} />
        </div>
      </div>
      <div className="no-print shrink-0 pb-5">
        <div className="mx-auto max-w-[760px] px-5 sm:px-8">
          <Composer onSend={send} disabled={thinking} autoFocus />
        </div>
      </div>
    </div>
  );
}

function Composer({ onSend, disabled, autoFocus, large }: { onSend: (t: string) => void; disabled?: boolean; autoFocus?: boolean; large?: boolean }) {
  const [value, setValue] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { if (!disabled && autoFocus) ref.current?.focus(); }, [disabled, autoFocus]);

  function submit() {
    if (!value.trim() || disabled) return;
    onSend(value);
    setValue("");
    if (ref.current) ref.current.style.height = "auto";
  }

  return (
    <form
      onSubmit={(e) => { e.preventDefault(); submit(); }}
      className="flex items-end gap-2 rounded-2xl border border-line bg-surface p-2.5 pl-4 shadow-[var(--shadow)] transition-colors focus-within:border-brand/60 focus-within:ring-4 focus-within:ring-brand/10"
    >
      <textarea
        ref={ref}
        value={value}
        rows={1}
        onChange={(e) => {
          setValue(e.target.value);
          e.target.style.height = "auto";
          e.target.style.height = Math.min(e.target.scrollHeight, 160) + "px";
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); }
        }}
        placeholder="Ask about a course, e.g. CIF of Wireless Communication"
        className={`flex-1 resize-none bg-transparent py-2 leading-6 text-ink outline-none placeholder:text-muted ${large ? "text-[16px]" : "text-[15px]"}`}
      />
      <button
        type="submit"
        disabled={!value.trim() || disabled}
        aria-label="Send"
        className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand text-white transition-colors hover:bg-brand-ink disabled:bg-sunken disabled:text-muted"
      >
        <ArrowUp className="size-4" strokeWidth={2.25} />
      </button>
    </form>
  );
}

function Welcome({ role, onSend }: { role: "student" | "faculty"; onSend: (s: string) => void }) {
  const courses = useCourses();
  const recent = [...courses].sort((a, b) => b.lastUpdated.localeCompare(a.lastUpdated)).slice(0, 4);
  const icons = [FileText, ListTree, BookMarked, CalendarRange];
  return (
    <div className="mx-auto max-w-[760px] px-5 pb-16 pt-[10vh] sm:px-8">
      <div className="text-center animate-rise">
        <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-[12.5px] text-ink-2 shadow-sm">
          <LogoMark size={12} /> {role === "faculty" ? "Faculty workspace" : "Student workspace"}
        </span>
        <h1 className="mt-5 font-display text-[36px] font-semibold leading-[1.1] tracking-[-0.03em] text-ink sm:text-[46px]">
          What would you like to know?
        </h1>
        <p className="mx-auto mt-3 max-w-[50ch] text-[15.5px] leading-relaxed text-ink-2">
          Ask about any course by its name, short form or code to see its syllabus, outcomes, evaluation and books.
        </p>
      </div>

      <div className="mt-8 animate-rise" style={{ animationDelay: "60ms" }}>
        <Composer onSend={onSend} autoFocus large />
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 animate-rise" style={{ animationDelay: "120ms" }}>
        {starterPrompts(role).map((p, i) => {
          const Icon = icons[i % icons.length];
          return (
            <button
              key={p}
              onClick={() => onSend(p)}
              className="card group flex items-center gap-3 p-3.5 text-left transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-sunken text-ink-2 transition-colors group-hover:bg-brand-soft group-hover:text-brand-ink">
                <Icon className="size-[18px]" />
              </span>
              <span className="text-[14.5px] font-medium text-ink">{p}</span>
            </button>
          );
        })}
      </div>

      <section className="mt-10 animate-rise" style={{ animationDelay: "180ms" }}>
        <p className="mb-3 px-1 text-[13px] font-medium text-muted">Recently updated courses</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {recent.map((c) => (
            <button
              key={c.code}
              onClick={() => onSend(`CIF of ${c.title}`)}
              className="flex items-center gap-3 rounded-2xl bg-sunken p-3 text-left transition-colors hover:bg-brand-soft"
            >
              <span className="rounded-lg bg-surface px-2 py-1 font-mono text-[11.5px] font-medium text-brand-ink shadow-sm">{c.code}</span>
              <span className="truncate text-[14px] font-medium text-ink">{c.title}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

function Message({ m, onSend }: { m: ChatMessage; onSend: (s: string) => void }) {
  if (m.role === "user") {
    return (
      <div className="flex justify-end animate-rise">
        <p className="max-w-[80%] rounded-2xl rounded-br-md bg-brand px-4 py-2.5 text-[15px] text-white">{m.text}</p>
      </div>
    );
  }
  const cif = m.cif ? getCif(m.cif) : undefined;
  return (
    <div className="space-y-4 animate-rise">
      <RichText text={m.text} />
      {cif && <CifCard cif={cif} initial={m.focus} />}
      {m.courses && m.courses.length > 0 && (
        <div className="card overflow-hidden px-1 [&>*:first-child]:border-t-0">
          {m.courses.map((code) => {
            const c = getCif(code);
            return c && <CourseRow key={code} cif={c} onClick={() => onSend(`CIF of ${c.title}`)} />;
          })}
        </div>
      )}
      {m.mentors && (
        <div className="space-y-2.5">
          {m.mentors.matches.map((x) => {
            const f = getFaculty(x.id);
            return f && <FacultyCard key={x.id} faculty={f} matched={x.matched} interest={m.mentors!.interest} compact />;
          })}
          <Link href={`/mentors?q=${encodeURIComponent(m.mentors.interest)}`} className="inline-block px-1 text-[13px] font-medium text-brand-ink hover:underline">
            See everyone who works on {m.mentors.interest}
          </Link>
        </div>
      )}
      {m.suggestions && (
        <div className="flex flex-wrap gap-2">
          {m.suggestions.map((s) => (
            <button key={s} onClick={() => onSend(s)} className="rounded-full border border-line bg-surface px-3.5 py-1.5 text-[13px] font-medium text-ink-2 transition-colors hover:border-brand/40 hover:text-brand-ink">
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function RichText({ text }: { text: string }) {
  return (
    <div className="space-y-1 text-[15.5px] leading-relaxed text-ink">
      {text.split("\n").map((line, i) => (
        <p key={i}>
          {line.split(/(\*\*[^*]+\*\*)/).map((part, j) =>
            part.startsWith("**") ? <strong key={j} className="font-semibold">{part.slice(2, -2)}</strong> : <span key={j}>{part}</span>,
          )}
        </p>
      ))}
    </div>
  );
}
