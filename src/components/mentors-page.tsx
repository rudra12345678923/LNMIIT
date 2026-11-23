"use client";

import clsx from "clsx";
import { Search, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useApp } from "@/components/providers";
import { FACULTY, INTEREST_IDEAS, getFaculty, matchFaculty } from "@/lib/faculty";
import { useMentoring, useMyMentoring } from "@/lib/mentoring";
import { Chip, Empty, Page, RoleOnly } from "@/components/ui";
import { FacultyCard } from "@/components/mentor-cards";

// Students: tell us what you are interested in, see the faculty whose
// research fits, and send an interest request.

const DEPTS = [...new Set(FACULTY.map((f) => f.dept))];

export function MentorsPage() {
  return (
    <RoleOnly role="student">
      <Mentors />
    </RoleOnly>
  );
}

function Mentors() {
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [dept, setDept] = useState<string>("");
  const { requests } = useMyMentoring();
  const { withdraw } = useMentoring();
  const { email } = useApp();

  const matches = useMemo(() => (q.trim() ? matchFaculty(q, 40) : []), [q]);
  const shown = q.trim()
    ? matches.filter((m) => !dept || m.faculty.dept === dept)
    : FACULTY.filter((f) => (!dept || f.dept === dept) && f.areas.length).map((f) => ({ faculty: f, matched: [] as string[], score: 0 }));

  return (
    <Page
      wide
      title="Find a mentor"
      subtitle="Tell us what you're curious about. We'll suggest LNMIIT faculty whose research fits, and you can let them know you're interested."
    >
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0">
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-muted" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="I'm interested in… e.g. machine learning, VLSI, cryptography"
              className="h-12 w-full rounded-2xl border border-line-strong bg-surface pl-11 pr-10 text-[15px] text-ink shadow-sm outline-none placeholder:text-muted focus:border-brand focus:ring-4 focus:ring-brand/15"
            />
            {q && <button onClick={() => setQ("")} aria-label="Clear" className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink"><X className="size-4" /></button>}
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {INTEREST_IDEAS.map((i) => (
              <button key={i} onClick={() => setQ(i)} className={clsx("rounded-full border px-3 py-1 text-[12.5px] transition-colors", q.toLowerCase() === i.toLowerCase() ? "border-brand bg-brand-soft text-brand-ink" : "border-line text-ink-2 hover:border-brand/40")}>{i}</button>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-1">
            {["", ...DEPTS].map((d) => (
              <button key={d || "all"} onClick={() => setDept(d)} className={clsx("h-7 rounded-lg px-2.5 text-[12.5px] font-medium", dept === d ? "bg-ink text-bg" : "text-muted hover:bg-sunken hover:text-ink")}>{d || "All departments"}</button>
            ))}
          </div>

          <p className="mt-5 text-[13px] text-muted">
            {q.trim() ? (shown.length ? `${shown.length} faculty work on this, best match first` : "") : `Browsing ${shown.length} faculty. Type an interest to see who fits best.`}
          </p>
          <div className="mt-3 space-y-3">
            {shown.slice(0, 40).map((m) => <FacultyCard key={m.faculty.id} faculty={m.faculty} matched={m.matched} interest={q.trim()} compact={!!q.trim()} />)}
            {q.trim() && !shown.length && (
              <Empty title="No faculty list this as a research area">Try a broader word (for example “security” instead of “malware analysis”), or browse by department.</Empty>
            )}
          </div>
        </div>

        <aside className="space-y-3 lg:sticky lg:top-6">
          <section className="card p-5">
            <h2 className="text-[15px] font-semibold text-ink">My requests</h2>
            {requests.length ? (
              <ul className="mt-3 space-y-3">
                {requests.map((r) => {
                  const f = getFaculty(r.facultyId);
                  return (
                    <li key={r.id} className="border-b border-line pb-3 last:border-0 last:pb-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-medium text-ink">{f?.name}</p>
                          <p className="text-[12.5px] text-muted">{r.interest}</p>
                        </div>
                        <Chip tone={r.status === "accepted" ? "green" : r.status === "pending" ? "orange" : "neutral"}>{r.status === "pending" ? "Waiting" : r.status === "accepted" ? "Connected" : "Declined"}</Chip>
                      </div>
                      {r.reply && <p className="mt-1.5 text-[12.5px] italic text-ink-2">“{r.reply}”</p>}
                      <div className="mt-1.5 text-[12.5px]">
                        {r.status === "accepted" && <Link href={`/mentoring/${r.id}`} className="font-medium text-brand-ink hover:underline">Open shared space</Link>}
                        {r.status === "pending" && r.studentEmail === email && <button onClick={() => withdraw(r.id)} className="text-muted hover:text-orange">Withdraw</button>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="mt-2 text-[13px] text-ink-2">You haven&apos;t reached out to anyone yet. Pick an interest and tap “I&apos;m interested” on a faculty card.</p>}
          </section>
          <p className="px-1 text-[12px] leading-relaxed text-muted">
            Tip: you can also ask in chat, for example “I&apos;m interested in computer vision, who can guide me?”
          </p>
        </aside>
      </div>
    </Page>
  );
}
