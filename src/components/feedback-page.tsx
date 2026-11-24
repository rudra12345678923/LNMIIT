"use client";

import clsx from "clsx";
import { CheckCircle2 } from "lucide-react";
import { useApp } from "@/components/providers";
import { useClassrooms } from "@/lib/classrooms";
import { getCif } from "@/lib/knowledge";
import { useAccreditation } from "@/lib/accreditation";
import { Chip, Empty, Page, RoleOnly } from "@/components/ui";

// Course exit survey (students). For each course outcome the student says how
// confident they are that they can now do it. This is the "indirect"
// attainment that NBA asks for next to marks.

const SCALE = ["Not at all", "A little", "Somewhat", "Mostly", "Fully"];

export function FeedbackPage() {
  return (
    <RoleOnly role="student">
      <Survey />
    </RoleOnly>
  );
}

function Survey() {
  const { email } = useApp();
  const { classrooms } = useClassrooms();
  const obe = useAccreditation();
  const rooms = classrooms.filter((c) => c.courseCode && getCif(c.courseCode) && c.members.some((m) => m.email === email));

  if (!obe.ready) return <Page title="Course feedback"><div className="h-40" /></Page>;
  return (
    <Page title="Course feedback" subtitle="For each thing your course promised to teach, say how confident you are that you can now do it. Your instructor sees the class average, not your name.">
      {!rooms.length && <Empty title="No courses to review">You will see your courses here once your instructor adds you to a classroom.</Empty>}
      <div className="space-y-4">
        {rooms.map((r) => {
          const cif = getCif(r.courseCode!)!;
          const mine = obe.courseFor(r.id, r.courseCode)?.survey[email] ?? {};
          const done = cif.outcomes.filter((o) => mine[o.id]).length;
          return (
            <section key={r.id} className="card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
                <div>
                  <h2 className="text-[15px] font-semibold text-ink">{cif.title}</h2>
                  <p className="text-[12.5px] text-muted">{cif.code} · {r.section}</p>
                </div>
                {done === cif.outcomes.length ? <Chip tone="green"><CheckCircle2 className="size-3.5" /> Done, thank you</Chip> : <Chip tone="orange">{done}/{cif.outcomes.length} answered</Chip>}
              </div>
              <ul>
                {cif.outcomes.map((o) => (
                  <li key={o.id} className="border-b border-line px-5 py-3.5 last:border-0">
                    <p className="text-[14px] text-ink"><span className="mr-2 font-mono text-[12px] font-semibold text-brand-ink">{o.id}</span>I can {o.text.charAt(0).toLowerCase()}{o.text.slice(1)}</p>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {SCALE.map((label, i) => (
                        <button key={label} onClick={() => obe.rate(r.id, r.courseCode, email, o.id, i + 1)}
                          className={clsx("h-8 rounded-lg border px-3 text-[12.5px] font-medium transition-colors",
                            mine[o.id] === i + 1 ? "border-brand bg-brand text-white" : "border-line-strong text-ink-2 hover:border-brand hover:text-ink")}>
                          {label}
                        </button>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </Page>
  );
}
