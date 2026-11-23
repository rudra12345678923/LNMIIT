"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import clsx from "clsx";
import { CifHeader, SectionBody, Status, fmtDate } from "@/components/cif";
import { SECTION_LABELS, type CIF, type CifSection } from "@/lib/types";

const ORDER: CifSection[] = ["overview", "outcomes", "syllabus", "evaluation", "books"];
const TITLES: Record<CifSection, string> = {
  overview: "Overview",
  outcomes: "Course outcomes",
  syllabus: "Syllabus",
  evaluation: "Evaluation scheme",
  books: "Textbooks and references",
};

/** Full-page, printable Course Information Form. */
export function CifDocument({ cif }: { cif: CIF }) {
  const [active, setActive] = useState<CifSection>("overview");

  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => {
        const v = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (v) setActive(v.target.id as CifSection);
      },
      { rootMargin: "-10% 0px -70% 0px" },
    );
    ORDER.forEach((s) => { const el = document.getElementById(s); if (el) obs.observe(el); });
    return () => obs.disconnect();
  }, []);

  return (
    <div className="mx-auto max-w-[1080px] px-5 pb-24 pt-8 sm:px-8">
      <div className="no-print flex items-center justify-between text-[13px]">
        <Link href="/courses" className="text-muted hover:text-ink">← Courses</Link>
        <div className="flex items-center gap-5">
          <Link href={`/?q=${encodeURIComponent(`Tell me about ${cif.title}`)}`} className="hidden text-muted hover:text-ink sm:inline">Ask about this course</Link>
          <button onClick={() => window.print()} className="rounded-xl bg-brand px-3.5 py-2 font-medium text-white transition-colors hover:bg-brand-ink">
            Print or save PDF
          </button>
        </div>
      </div>

      <div className="mt-12 grid gap-12 lg:grid-cols-[1fr_180px]">
        <article className="card min-w-0 p-6 animate-rise sm:p-10">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <p className="label">Course information form</p>
            <Status status={cif.status} />
          </div>
          <div className="pt-8">
            <CifHeader cif={cif} size="lg" />
          </div>

          {ORDER.map((s, i) => (
            <section key={s} id={s} className="mt-14 scroll-mt-8">
              <h3 className="mb-5 flex items-baseline gap-4">
                <span className="font-mono text-[12px] text-brand-ink">{String(i + 1).padStart(2, "0")}</span>
                <span className="font-display text-[24px] font-semibold tracking-[-0.02em] text-ink">{TITLES[s]}</span>
              </h3>
              <SectionBody cif={cif} section={s} />
            </section>
          ))}

          <footer className="mt-16 flex flex-wrap justify-between gap-2 border-t border-line pt-3 font-mono text-[11px] text-muted">
            <span>{cif.code} · Academic year {cif.academicYear}</span>
            <span>Revised {fmtDate(cif.lastUpdated, "long")}</span>
          </footer>
        </article>

        <aside className="no-print hidden lg:block">
          <nav className="sticky top-8 pt-[52px]">
            <p className="label mb-3">Contents</p>
            {ORDER.map((s, i) => (
              <a
                key={s}
                href={`#${s}`}
                className={clsx(
                  "flex gap-3 py-1.5 text-[13px] transition-colors",
                  active === s ? "text-ink" : "text-muted hover:text-ink",
                )}
              >
                <span className={clsx("font-mono text-[11px] leading-5", active === s ? "text-brand-ink" : "")}>{String(i + 1).padStart(2, "0")}</span>
                {SECTION_LABELS[s]}
              </a>
            ))}
          </nav>
        </aside>
      </div>
    </div>
  );
}
