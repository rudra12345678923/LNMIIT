"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { useCourses } from "@/lib/knowledge";
import { filterCourses } from "@/lib/search";
import { DEPARTMENTS, type Department } from "@/lib/types";
import { CourseRow } from "@/components/cif";

export function CourseCatalogue() {
  const CIFS = useCourses();
  const [q, setQ] = useState("");
  const [dept, setDept] = useState<Department | "All">("All");
  const [sem, setSem] = useState<number | "All">("All");

  const depts = useMemo(() => Array.from(new Set(CIFS.map((c) => c.department))), [CIFS]);
  const sems = useMemo(() => Array.from(new Set(CIFS.map((c) => c.semester))).sort((a, b) => a - b), [CIFS]);

  const results = filterCourses(q)
    .filter((c) => dept === "All" || c.department === dept)
    .filter((c) => sem === "All" || c.semester === sem)
    .sort((a, b) => a.semester - b.semester || a.code.localeCompare(b.code));

  // Group by semester, the way a printed course book reads.
  const groups = results.reduce<Record<number, typeof results>>((acc, c) => {
    (acc[c.semester] ??= []).push(c);
    return acc;
  }, {});

  return (
    <div className="mx-auto max-w-[920px] px-5 pb-20 pt-12 sm:px-8 sm:pt-16">
      <header className="animate-rise">
        <p className="label">Course catalogue</p>
        <h1 className="mt-3 font-display text-[36px] font-semibold leading-tight tracking-[-0.03em] sm:text-[46px]">Courses</h1>
        <p className="mt-2 text-[15px] text-ink-2">
          {CIFS.length} courses across {depts.length} departments.
        </p>
      </header>

      <div className="sticky top-0 z-10 -mx-2 mt-8 bg-bg/90 px-2 pb-3 pt-2 backdrop-blur">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by name, short form or code"
          className="h-12 w-full rounded-2xl border border-line bg-surface px-4 text-[15.5px] text-ink shadow-[var(--shadow)] outline-none transition placeholder:text-muted focus:border-brand/60 focus:ring-4 focus:ring-brand/10"
        />
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[13px]">
          <Filter active={dept === "All"} onClick={() => setDept("All")}>All</Filter>
          {depts.map((d) => (
            <Filter key={d} active={dept === d} onClick={() => setDept(d)} title={DEPARTMENTS[d]}>{d}</Filter>
          ))}
          <span className="h-3.5 w-px bg-line-strong" />
          <Filter active={sem === "All"} onClick={() => setSem("All")}>Any semester</Filter>
          {sems.map((s) => (
            <Filter key={s} active={sem === s} onClick={() => setSem(s)}>S{s}</Filter>
          ))}
        </div>
      </div>

      {results.length ? (
        <div className="mt-6 space-y-10">
          {Object.entries(groups).map(([s, list]) => (
            <section key={s}>
              <div className="mb-1 flex items-baseline justify-between px-2">
                <h2 className="font-display text-[15px] font-semibold text-ink">Semester {s}</h2>
                <span className="font-mono text-[11px] text-muted">{list.length} {list.length === 1 ? "course" : "courses"}</span>
              </div>
              <div className="card overflow-hidden px-1 [&>*:first-child]:border-t-0">
                {list.map((c) => <CourseRow key={c.code} cif={c} href={`/courses/${c.code}`} />)}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="mt-16 text-center">
          <p className="font-display text-[20px] font-semibold text-ink-2">Nothing matches that.</p>
          <button onClick={() => { setQ(""); setDept("All"); setSem("All"); }} className="mt-2 text-[13px] text-muted underline underline-offset-4 hover:text-ink">
            Clear search and filters
          </button>
        </div>
      )}
    </div>
  );
}

function Filter({ active, children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { active: boolean }) {
  return (
    <button
      {...rest}
      className={clsx(
        "rounded-full px-3 py-1 text-[13px] font-medium transition-colors",
        active ? "bg-ink text-bg" : "bg-sunken text-ink-2 hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}
