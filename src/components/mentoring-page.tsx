"use client";

import clsx from "clsx";
import { Check, Search, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useApp } from "@/components/providers";
import { useAcademics } from "@/lib/academics";
import { FACULTY } from "@/lib/faculty";
import { useMentoring, useMyMentoring } from "@/lib/mentoring";
import { Button, Chip, Empty, Page, RoleOnly, Stat, inputCls } from "@/components/ui";
import { agoDays, menteeProgress } from "@/components/mentoring-stats";

// Faculty: interest requests from students, and the students you mentor.

export function MentoringPage() {
  return (
    <RoleOnly role="faculty">
      <Mentoring />
    </RoleOnly>
  );
}

function Mentoring() {
  const { email } = useApp();
  const { faculty, requests } = useMyMentoring();
  const { claim, ready } = useMentoring();
  if (!ready) return <Page title="Mentoring"><div className="h-40" /></Page>;
  if (!faculty) return <ClaimProfile />;

  const pending = requests.filter((r) => r.status === "pending");
  const mentees = requests.filter((r) => r.status === "accepted");
  return (
    <Page
      wide
      eyebrow="Teaching"
      title="Mentoring"
      subtitle="Students who are interested in your research areas. Accept a request to open a shared space with them for files, tasks and progress."
    >
      <div className="card flex flex-wrap items-start gap-4 p-5">
        <div className="min-w-0 flex-1">
          <p className="text-[12.5px] text-muted">Your faculty profile</p>
          <p className="mt-0.5 text-[16px] font-semibold text-ink">{faculty.name}</p>
          <p className="text-[13px] text-ink-2">{faculty.designation} · {faculty.department}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">{faculty.areas.map((a) => <Chip key={a}>{a}</Chip>)}</div>
        </div>
        <button className="text-[12.5px] text-muted underline underline-offset-2 hover:text-ink" onClick={() => claim(email, null)}>Not you? Change</button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <Stat label="Waiting for you" value={pending.length} hint="interest requests" />
        <Stat label="Mentees" value={mentees.length} hint="connected students" />
        <Stat label="Students matched to you" value={requests.length} hint="all time" />
      </div>

      <h2 className="mt-8 text-[17px] font-semibold text-ink">Requests</h2>
      <div className="mt-3 space-y-3">
        {pending.length ? pending.map((r) => <RequestCard key={r.id} id={r.id} />) : <p className="text-[14px] text-ink-2">No pending requests. Students find you through your research areas.</p>}
      </div>

      <h2 className="mt-8 text-[17px] font-semibold text-ink">Your mentees</h2>
      {mentees.length ? <MenteeTable ids={mentees.map((m) => m.id)} /> : <div className="mt-3"><Empty title="No mentees yet">Accept a request and the student shows up here with their progress.</Empty></div>}
    </Page>
  );
}

function ClaimProfile() {
  const { email } = useApp();
  const { claim, requests } = useMentoring();
  const [q, setQ] = useState("");
  const waiting = (id: string) => requests.filter((r) => r.facultyId === id && r.status === "pending").length;
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return FACULTY.filter((f) => !s || f.name.toLowerCase().includes(s) || f.department.toLowerCase().includes(s))
      .sort((a, b) => waiting(b.id) - waiting(a.id) || a.name.localeCompare(b.name))
      .slice(0, 30);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, requests]);
  return (
    <Page eyebrow="Teaching" title="Mentoring" subtitle="First, tell us which entry in the LNMIIT faculty directory is you. Students' interest requests are sent to that profile.">
      <div className="relative max-w-[520px]">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
        <input autoFocus className={clsx(inputCls, "h-11 pl-10")} placeholder="Search your name or department" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <ul className="card mt-4 divide-y divide-line overflow-hidden">
        {list.map((f) => (
          <li key={f.id} className="flex items-center justify-between gap-3 px-5 py-3">
            <div className="min-w-0">
              <p className="text-[14.5px] font-medium text-ink">{f.name}</p>
              <p className="truncate text-[12.5px] text-muted">{f.designation} · {f.department}{f.areas.length ? ` · ${f.areas.slice(0, 3).join(", ")}` : ""}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {waiting(f.id) > 0 && <Chip tone="orange">{waiting(f.id)} waiting</Chip>}
              <Button size="sm" variant="secondary" onClick={() => claim(email, f.id)}>This is me</Button>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[12px] text-muted">With LNMIIT Google sign-in this step goes away: your staff email will pick your profile automatically.</p>
    </Page>
  );
}

function RequestCard({ id }: { id: string }) {
  const { requests, respond } = useMentoring();
  const { logs } = useAcademics();
  const r = requests.find((x) => x.id === id)!;
  const [reply, setReply] = useState("");
  const studied = logs.filter((l) => l.email === r.studentEmail && Date.now() - new Date(l.date).getTime() < 14 * 86_400_000).reduce((a, l) => a + l.minutes, 0);
  return (
    <article className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[14px] font-medium uppercase text-ink">{r.studentEmail.split("@")[0]}</p>
          <p className="mt-0.5 text-[13px] text-ink-2">Interested in <span className="font-medium text-brand-ink">{r.interest}</span> · {agoDays(r.createdAt).toLowerCase()}</p>
        </div>
        {studied > 0 && <Chip>{Math.round(studied / 60)} h studied in the last 2 weeks</Chip>}
      </div>
      {r.message && <p className="mt-3 rounded-xl bg-sunken px-3.5 py-2.5 text-[14px] leading-relaxed text-ink">{r.message}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input className={clsx(inputCls, "h-9 min-w-[220px] flex-1 py-1")} placeholder="Reply (optional), e.g. Let's meet on Thursday at 4 PM" value={reply} onChange={(e) => setReply(e.target.value)} />
        <Button size="sm" onClick={() => respond(r.id, "accepted", reply)}><Check className="size-4" /> Accept</Button>
        <Button size="sm" variant="ghost" onClick={() => respond(r.id, "declined", reply)}><X className="size-4" /> Decline</Button>
      </div>
    </article>
  );
}

function MenteeTable({ ids }: { ids: string[] }) {
  const { requests, items } = useMentoring();
  const { logs } = useAcademics();
  return (
    <div className="card mt-3 overflow-x-auto">
      <table className="w-full min-w-[680px] text-left text-[13.5px]">
        <thead className="text-[12px] text-muted">
          <tr className="border-b border-line">
            <th className="px-5 py-2 font-medium">Student</th>
            <th className="px-3 py-2 font-medium">Interest</th>
            <th className="px-3 py-2 font-medium">Tasks done</th>
            <th className="px-3 py-2 text-right font-medium">Study this week</th>
            <th className="px-3 py-2 font-medium">Last active</th>
            <th className="px-5 py-2 font-medium">Status</th>
          </tr>
        </thead>
        <tbody>
          {ids.map((id) => {
            const r = requests.find((x) => x.id === id)!;
            const p = menteeProgress(r, items, logs);
            return (
              <tr key={id} className="border-b border-line last:border-0 hover:bg-sunken/60">
                <td className="px-5 py-2.5"><Link href={`/mentoring/${id}`} className="font-mono uppercase text-brand-ink hover:underline">{r.studentEmail.split("@")[0]}</Link></td>
                <td className="px-3 py-2.5 text-ink-2">{r.interest}</td>
                <td className="px-3 py-2.5">
                  <span className="flex items-center gap-2">
                    <span className="h-1.5 w-16 overflow-hidden rounded-full bg-sunken"><span className="block h-full rounded-full bg-brand" style={{ width: `${p.tasks ? (p.done / p.tasks) * 100 : 0}%` }} /></span>
                    <span className="font-mono text-[12px] text-ink-2">{p.done}/{p.tasks}</span>
                  </span>
                </td>
                <td className="px-3 py-2.5 text-right font-mono tabular-nums text-ink">{p.week} min</td>
                <td className="px-3 py-2.5 text-ink-2">{agoDays(p.last)}</td>
                <td className="px-5 py-2.5"><Chip tone={p.status === "Active" ? "green" : p.status === "Behind" ? "orange" : "neutral"}>{p.status}</Chip></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

