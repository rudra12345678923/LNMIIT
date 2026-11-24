"use client";

import clsx from "clsx";
import { AlertTriangle, BellRing, Check, Send, X } from "lucide-react";
import { useState } from "react";
import { useApp } from "@/components/providers";
import { rollFromEmail, timeAgo, useClassrooms } from "@/lib/classrooms";
import { useAttendance } from "@/lib/attendance";
import { useEarlyWarning, type StudentRisk } from "@/lib/early-warning";
import type { Classroom } from "@/lib/types";
import { Button, Chip, inputCls } from "@/components/ui";

// Early-warning panel for the faculty progress page, and the banner students
// see when their instructor checks in on them.

function draft(room: Classroom, s: StudentRisk) {
  const first = s.reasons[0]?.toLowerCase() ?? "you seem to be falling behind";
  return `Hi, I noticed in ${room.name} that ${first}. Is everything okay? Drop by my office hours this week and we'll make a plan to catch up.`;
}

export function EarlyWarningPanel({ room }: { room: Classroom }) {
  const { email } = useApp();
  const { nudge, nudges } = useAttendance();
  const risks = useEarlyWarning(room).filter((r) => r.risk !== "OK");
  const [writing, setWriting] = useState<{ to: string; text: string } | null>(null);

  return (
    <section className="card mt-4 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-xl bg-orange/10 text-orange"><AlertTriangle className="size-4" /></span>
          <div>
            <h2 className="text-[15px] font-semibold text-ink">Early warning</h2>
            <p className="text-[12.5px] text-muted">Attendance, study after class, marks and practice quizzes, checked together.</p>
          </div>
        </div>
        <span className="text-[12.5px] text-muted">{risks.filter((r) => r.risk === "High").length} high risk · {risks.filter((r) => r.risk === "Watch").length} to watch</span>
      </div>
      {risks.length ? (
        <ul>
          {risks.map((s) => {
            const sent = nudges.find((n) => n.to === s.email && n.classroomId === room.id);
            return (
              <li key={s.email} className="border-b border-line px-5 py-3 last:border-0">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[13px] uppercase text-ink">{rollFromEmail(s.email)}</span>
                      <Chip tone={s.risk === "High" ? "orange" : "neutral"}>{s.risk === "High" ? "High risk" : "Watch"}</Chip>
                    </div>
                    <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-ink-2">
                      {s.reasons.map((r) => <li key={r} className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-orange" />{r}</li>)}
                    </ul>
                  </div>
                  {sent ? (
                    <span className="flex items-center gap-1.5 text-[12.5px] text-muted"><Check className="size-4 text-emerald-500" /> Checked in {timeAgo(sent.createdAt)}{sent.read ? ", seen" : ""}</span>
                  ) : (
                    <Button size="sm" variant="secondary" onClick={() => setWriting({ to: s.email, text: draft(room, s) })}><Send className="size-3.5" /> Check in</Button>
                  )}
                </div>
                {writing?.to === s.email && (
                  <form className="mt-3" onSubmit={(e) => { e.preventDefault(); nudge({ to: s.email, from: email, classroomId: room.id, text: writing.text.trim() }); setWriting(null); }}>
                    <textarea rows={3} className={inputCls} value={writing.text} onChange={(e) => setWriting({ ...writing, text: e.target.value })} />
                    <div className="mt-2 flex gap-2">
                      <Button size="sm" type="submit" disabled={!writing.text.trim()}>Send to student</Button>
                      <Button size="sm" variant="ghost" type="button" onClick={() => setWriting(null)}>Cancel</Button>
                    </div>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      ) : <p className="px-5 py-4 text-[13.5px] text-ink-2">Nobody in this classroom is showing warning signs right now.</p>}
    </section>
  );
}

export function NudgeBanner() {
  const { email } = useApp();
  const { classrooms } = useClassrooms();
  const { nudges, readNudges } = useAttendance();
  const mine = nudges.filter((n) => n.to === email && !n.read);
  if (!mine.length) return null;
  return (
    <div className="mb-4 space-y-2">
      {mine.map((n) => (
        <div key={n.id} className={clsx("card flex items-start gap-3 border-l-4 !border-l-orange px-5 py-4")}>
          <BellRing className="mt-0.5 size-5 shrink-0 text-orange" />
          <div className="min-w-0 flex-1">
            <p className="text-[12.5px] text-muted">{n.from} · {classrooms.find((c) => c.id === n.classroomId)?.name} · {timeAgo(n.createdAt)}</p>
            <p className="mt-1 text-[14px] leading-relaxed text-ink">{n.text}</p>
          </div>
          <button onClick={() => readNudges([n.id])} aria-label="Dismiss" className="grid size-8 place-items-center rounded-lg text-muted hover:bg-sunken hover:text-ink"><X className="size-4" /></button>
        </div>
      ))}
    </div>
  );
}
