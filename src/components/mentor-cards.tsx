"use client";

import clsx from "clsx";
import { Check, Send } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/components/providers";
import type { Faculty } from "@/lib/faculty";
import { useMentoring } from "@/lib/mentoring";
import { Button, Chip, inputCls } from "@/components/ui";

const initials = (name: string) => name.split(/\s+/).filter((w) => /^[A-Z]/.test(w)).slice(0, 2).map((w) => w[0]).join("");

/** One faculty member with their research areas and, for students, an "I'm interested" request. */
export function FacultyCard({ faculty: f, matched = [], interest = "", compact }: { faculty: Faculty; matched?: string[]; interest?: string; compact?: boolean }) {
  const { role, email } = useApp();
  const { requests, sendInterest } = useMentoring();
  const existing = requests.find((r) => r.studentEmail === email && r.facultyId === f.id && r.status !== "declined");
  const [open, setOpen] = useState(false);
  const [topic, setTopic] = useState(interest);
  const [msg, setMsg] = useState("");
  const areas = compact ? [...matched, ...f.areas.filter((a) => !matched.includes(a))].slice(0, 5) : f.areas;

  return (
    <article className="card p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-[13px] font-semibold text-brand-ink">{initials(f.name)}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-[15px] font-semibold leading-tight text-ink">{f.name}</h3>
              <p className="mt-0.5 text-[12.5px] text-muted">{f.designation} · {f.department}</p>
            </div>
            {role === "student" && (
              existing ? (
                existing.status === "accepted"
                  ? <Link href={`/mentoring/${existing.id}`} className="text-[13px] font-medium text-brand-ink hover:underline">Open shared space</Link>
                  : <Chip tone="orange"><Check className="size-3.5" /> Interest sent</Chip>
              ) : !open && <Button size="sm" onClick={() => { setOpen(true); setTopic(topic || matched[0] || f.areas[0] || ""); }}>I&apos;m interested</Button>
            )}
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {areas.length ? areas.map((a) => (
              <span key={a} className={clsx("rounded-full px-2.5 py-0.5 text-[12px]", matched.includes(a) ? "bg-brand-soft font-medium text-brand-ink" : "bg-sunken text-ink-2")}>{a}</span>
            )) : <span className="text-[12.5px] text-muted">Research areas are not listed on the faculty page.</span>}
            {compact && f.areas.length > areas.length && <span className="px-1 text-[12px] text-muted">+{f.areas.length - areas.length} more</span>}
          </div>
          {open && !existing && (
            <form
              className="mt-4 space-y-2.5 rounded-xl border border-line bg-bg p-3"
              onSubmit={(e) => { e.preventDefault(); if (topic.trim()) { sendInterest(email, f.id, topic, msg || `I'm interested in ${topic} and would like to learn and work on it under your guidance.`); setOpen(false); } }}
            >
              <label className="block text-[12.5px] font-medium text-ink-2">
                Your interest
                <input className={clsx(inputCls, "mt-1")} value={topic} onChange={(e) => setTopic(e.target.value)} />
              </label>
              <label className="block text-[12.5px] font-medium text-ink-2">
                A short note <span className="font-normal text-muted">(optional)</span>
                <textarea rows={3} className={clsx(inputCls, "mt-1")} value={msg} onChange={(e) => setMsg(e.target.value)}
                  placeholder="What you have done so far, what you'd like to work on, how much time you can give." />
              </label>
              <div className="flex gap-2">
                <Button size="sm" type="submit" disabled={!topic.trim()}><Send className="size-3.5" /> Send to {f.name.split(" ")[0]}</Button>
                <Button size="sm" type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              </div>
              <p className="text-[11.5px] text-muted">They get a notification with your interest and note. You can share files once they accept.</p>
            </form>
          )}
        </div>
      </div>
    </article>
  );
}
