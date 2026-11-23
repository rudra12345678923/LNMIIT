"use client";

import Link from "next/link";
import { useCourses } from "@/lib/knowledge";
import { Status, fmtDate } from "@/components/cif";
import { useApp } from "@/components/providers";

export function FacultyDashboard() {
  const { role, setRole } = useApp();
  const CIFS = useCourses();

  if (role !== "faculty") {
    return (
      <div className="mx-auto max-w-[680px] px-5 pt-[20vh] text-center sm:px-8">
        <p className="font-display text-[26px] font-semibold tracking-[-0.02em] text-ink">This area is for faculty.</p>
        <button onClick={() => setRole("faculty")} className="mt-4 text-[14px] text-muted underline underline-offset-4 hover:text-ink">
          Sign in as faculty
        </button>
      </div>
    );
  }

  const count = (s: string) => CIFS.filter((c) => c.status === s).length;
  const stats = [
    ["Published", count("Published")],
    ["Needs review", count("Needs review")],
    ["Draft", count("Draft")],
  ] as const;
  const sorted = [...CIFS].sort((a, b) => {
    const rank = { "Needs review": 0, Draft: 1, Published: 2 };
    return rank[a.status] - rank[b.status] || a.code.localeCompare(b.code);
  });

  return (
    <div className="mx-auto max-w-[920px] px-5 pb-20 pt-12 sm:px-8 sm:pt-16">
      <header className="animate-rise">
        <p className="label">Faculty · 2026–27</p>
        <h1 className="mt-3 font-display text-[36px] font-semibold leading-tight tracking-[-0.03em] sm:text-[46px]">Course forms</h1>
        <p className="mt-2 text-[15px] text-ink-2">Review and keep course information forms current for the academic year.</p>
      </header>

      <dl className="mt-10 grid grid-cols-3 gap-3">
        {stats.map(([label, n]) => (
          <div key={label} className="card px-5">
            <dd className="pt-5 font-display text-[40px] font-light leading-none tracking-[-0.03em] text-ink">{n}</dd>
            <dt className="pb-5 pt-2 text-[13px] text-muted">{label}</dt>
          </div>
        ))}
      </dl>

      <section className="mt-12">
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="font-display text-[19px] font-semibold tracking-[-0.01em] text-ink">All forms</h2>
          <span className="font-mono text-[11px] text-muted">Sorted by attention needed</span>
        </div>
        <div className="card overflow-x-auto px-4">
          <table className="w-full min-w-[560px] border-collapse text-[14px]">
            <thead>
              <tr className="border-b border-line text-left">
                <th className="label py-2 pr-4 font-normal">Code</th>
                <th className="label py-2 pr-4 font-normal">Course</th>
                <th className="label py-2 pr-4 font-normal">Sem</th>
                <th className="label py-2 pr-4 font-normal">Revised</th>
                <th className="label py-2 font-normal">Status</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((c) => (
                <tr key={c.code} className="border-b border-line transition-colors hover:bg-sunken">
                  <td className="py-3 pr-4 font-mono text-[12px] text-brand-ink">{c.code}</td>
                  <td className="py-3 pr-4">
                    <Link href={`/courses/${c.code}`} className="text-ink hover:underline hover:underline-offset-4">{c.title}</Link>
                  </td>
                  <td className="py-3 pr-4 font-mono text-[12px] text-muted">{c.semester}</td>
                  <td className="whitespace-nowrap py-3 pr-4 font-mono text-[12px] text-muted">{fmtDate(c.lastUpdated)}</td>
                  <td className="py-3"><Status status={c.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-12 rounded-2xl border-2 border-dashed border-line-strong px-6 py-8 sm:px-8">
        <h2 className="font-display text-[19px] font-semibold tracking-[-0.01em] text-ink">Upload a course form</h2>
        <p className="mt-1.5 max-w-[56ch] text-[14px] text-ink-2">
          Upload a PDF or Word file and it will be turned into a structured form that students can search and ask about.
        </p>
        <p className="mt-4 font-mono text-[11px] text-muted">Available in the next release</p>
      </section>
    </div>
  );
}
