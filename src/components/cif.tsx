"use client";

import Link from "next/link";
import { useState } from "react";
import clsx from "clsx";
import { DEPARTMENTS, SECTION_LABELS, type CIF, type CifSection } from "@/lib/types";

export const fmtDate = (iso: string, month: "short" | "long" = "short") =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month, year: "numeric" });

export function Status({ status }: { status: CIF["status"] }) {
  const dot = { Published: "bg-emerald-600", "Needs review": "bg-amber-500", Draft: "bg-muted" }[status];
  return (
    <span className="inline-flex items-center gap-2 text-[13px] text-ink-2">
      <span className={clsx("size-[6px] rounded-full", dot)} />
      {status}
    </span>
  );
}

export function MetaLine({ cif }: { cif: CIF }) {
  return (
    <p className="font-mono text-[12px] text-muted">
      <span className="text-brand-ink">{cif.code}</span>
      <span className="mx-2 text-line-strong">/</span>
      {cif.department}
      <span className="mx-2 text-line-strong">/</span>
      Semester {cif.semester}
      <span className="mx-2 text-line-strong">/</span>
      {cif.type}
    </p>
  );
}

export function CreditsTable({ cif }: { cif: CIF }) {
  const { L, T, P, C } = cif.credits;
  const cells: [string, number, string][] = [["L", L, "Lecture"], ["T", T, "Tutorial"], ["P", P, "Practical"], ["C", C, "Credits"]];
  return (
    <table className="border-collapse font-mono text-[12px]">
      <tbody>
        <tr>
          {cells.map(([k, , full]) => (
            <th key={k} title={full} className="border border-line px-3 py-1 font-normal text-muted">{k}</th>
          ))}
        </tr>
        <tr>
          {cells.map(([k, v]) => (
            <td key={k} className={clsx("border border-line px-3 py-1 text-center", k === "C" ? "font-semibold text-ink" : "text-ink-2")}>{v}</td>
          ))}
        </tr>
      </tbody>
    </table>
  );
}

export function CifHeader({ cif, size = "md" }: { cif: CIF; size?: "md" | "lg" }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="min-w-0">
        <MetaLine cif={cif} />
        <h2 className={clsx("mt-2 font-display font-semibold leading-[1.1] tracking-[-0.025em] text-ink", size === "lg" ? "text-[34px] sm:text-[44px]" : "text-[26px]")}>
          {cif.title}
        </h2>
        <p className="mt-1.5 text-[13px] text-muted">{DEPARTMENTS[cif.department]}</p>
      </div>
      <CreditsTable cif={cif} />
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 border-t border-line py-3 sm:grid-cols-[140px_1fr] sm:gap-6">
      <dt className="label pt-[3px]">{label}</dt>
      <dd className="text-[14.5px] text-ink">{children}</dd>
    </div>
  );
}

export function Overview({ cif }: { cif: CIF }) {
  return (
    <div>
      <p className="max-w-[64ch] text-[16.5px] leading-[1.7] text-ink">{cif.description}</p>
      <dl className="mt-6">
        <Field label="Instructor">{cif.instructor}</Field>
        <Field label="Prerequisites">{cif.prerequisites.length ? cif.prerequisites.join("; ") : "None"}</Field>
        {cif.objectives.length > 0 && <Field label="Objectives">
          <ol className="space-y-1.5">
            {cif.objectives.map((o, i) => (
              <li key={o} className="flex gap-3">
                <span className="font-mono text-[12px] text-muted">{String.fromCharCode(97 + i)}.</span>
                <span>{o}</span>
              </li>
            ))}
          </ol>
        </Field>}
      </dl>
    </div>
  );
}

export function Outcomes({ cif }: { cif: CIF }) {
  return (
    <div>
      <p className="mb-3 text-[13px] text-muted">On completing the course, a student will be able to:</p>
      <table className="w-full border-collapse text-[14.5px]">
        <tbody>
          {cif.outcomes.map((o) => (
            <tr key={o.id} className="border-t border-line align-baseline">
              <td className="w-14 py-3 pr-4 font-mono text-[12px] text-brand-ink">{o.id}</td>
              <td className="py-3 pr-4 text-ink">{o.text}</td>
              <td className="hidden w-28 py-3 text-right font-mono text-[11px] text-muted sm:table-cell">{o.bloom}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Syllabus({ cif }: { cif: CIF }) {
  const total = cif.units.reduce((s, u) => s + u.hours, 0);
  return (
    <div>
      <ol>
        {cif.units.map((u, i) => (
          <li key={u.title} className="grid grid-cols-[36px_1fr_auto] gap-x-3 border-t border-line py-3.5">
            <span className="font-mono text-[12px] leading-6 text-muted">{String(i + 1).padStart(2, "0")}</span>
            <div>
              <p className="text-[15px] font-medium text-ink">{u.title}</p>
              <p className="mt-1 text-[13.5px] leading-relaxed text-ink-2">{u.topics.join(" · ")}</p>
            </div>
            <span className="font-mono text-[12px] leading-6 text-muted">{u.hours} h</span>
          </li>
        ))}
        <li className="grid grid-cols-[36px_1fr_auto] gap-x-3 border-t border-line-strong py-3">
          <span />
          <span className="text-[13px] text-muted">Total contact hours</span>
          <span className="font-mono text-[12px] font-semibold text-ink">{total} h</span>
        </li>
      </ol>
      {cif.labComponent && (
        <dl className="mt-4">
          <Field label="Laboratory">
            <ul className="space-y-1">
              {cif.labComponent.map((l) => <li key={l}>{l}</li>)}
            </ul>
          </Field>
        </dl>
      )}
    </div>
  );
}

export function Evaluation({ cif }: { cif: CIF }) {
  return (
    <table className="w-full border-collapse text-[14.5px]">
      <tbody>
        {cif.evaluation.map((e) => (
          <tr key={e.component} className="border-t border-line">
            <td className="py-3 pr-4 text-ink">{e.component}</td>
            <td className="w-[38%] py-3 pr-4">
              <div className="h-[3px] bg-sunken">
                <div className="h-full bg-ink" style={{ width: `${e.weight * 2}%` }} />
              </div>
            </td>
            <td className="w-14 py-3 text-right font-mono text-[12.5px] text-ink">{e.weight}%</td>
          </tr>
        ))}
        <tr className="border-t border-line-strong">
          <td className="py-3 text-[13px] text-muted">Total</td>
          <td />
          <td className="py-3 text-right font-mono text-[12.5px] font-semibold">
            {cif.evaluation.reduce((s, e) => s + e.weight, 0)}%
          </td>
        </tr>
      </tbody>
    </table>
  );
}

export function Books({ cif }: { cif: CIF }) {
  let n = 0;
  return (
    <dl>
      {([["Textbooks", cif.textbooks], ["References", cif.references]] as const).map(([label, list]) => (
        <Field key={label} label={label}>
          <ol className="space-y-2">
            {list.map((b) => (
              <li key={b} className="flex gap-3">
                <span className="font-mono text-[12px] text-muted">[{++n}]</span>
                <span>{b}</span>
              </li>
            ))}
          </ol>
        </Field>
      ))}
    </dl>
  );
}

export function SectionBody({ cif, section }: { cif: CIF; section: CifSection }) {
  switch (section) {
    case "overview": return <Overview cif={cif} />;
    case "outcomes": return <Outcomes cif={cif} />;
    case "syllabus": return <Syllabus cif={cif} />;
    case "evaluation": return <Evaluation cif={cif} />;
    case "books": return <Books cif={cif} />;
  }
}

/** The CIF as it appears inside a chat answer. */
export function CifCard({ cif, initial = "overview" }: { cif: CIF; initial?: CifSection }) {
  const [tab, setTab] = useState<CifSection>(initial);
  return (
    <article className="card overflow-hidden">
      <div className="px-5 pb-4 pt-5 sm:px-6">
        <CifHeader cif={cif} />
      </div>
      <div className="mx-5 flex gap-1 overflow-x-auto rounded-xl bg-sunken p-1 scrollbar-thin sm:mx-6">
        {(Object.keys(SECTION_LABELS) as CifSection[]).map((s) => (
          <button
            key={s}
            onClick={() => setTab(s)}
            className={clsx(
              "shrink-0 flex-1 rounded-lg px-3 py-1.5 text-[13px] font-medium transition",
              tab === s ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
            )}
          >
            {SECTION_LABELS[s]}
          </button>
        ))}
      </div>
      <div key={tab} className="animate-rise px-5 py-5 sm:px-6">
        <SectionBody cif={cif} section={tab} />
      </div>
      <div className="flex items-center justify-between border-t border-line bg-sunken/50 px-5 py-3 text-[12.5px] sm:px-6">
        <span className="text-muted">Revised {fmtDate(cif.lastUpdated)}</span>
        <Link href={`/courses/${cif.code}`} className="rounded-full bg-surface px-3 py-1 font-medium text-brand-ink shadow-sm ring-1 ring-line hover:ring-brand/40">
          Open full form →
        </Link>
      </div>
    </article>
  );
}

/** One line in a list of courses (chat results, catalogue). */
export function CourseRow({ cif, href, onClick }: { cif: CIF; href?: string; onClick?: () => void }) {
  const inner = (
    <>
      <span className="font-mono text-[12px] text-brand-ink">{cif.code}</span>
      <span className="truncate text-[15px] text-ink">{cif.title}</span>
      <span className="hidden font-mono text-[12px] text-muted sm:block">{cif.department}</span>
      <span className="hidden font-mono text-[12px] text-muted sm:block">S{cif.semester}</span>
      <span className="font-mono text-[12px] text-muted">{cif.credits.C} cr</span>
    </>
  );
  const cls =
    "grid w-full grid-cols-[76px_1fr_auto] items-baseline gap-x-4 border-t border-line px-3 py-3.5 text-left transition-colors hover:bg-sunken sm:grid-cols-[84px_1fr_48px_32px_40px]";
  return href ? <Link href={href} className={cls}>{inner}</Link> : <button onClick={onClick} className={cls}>{inner}</button>;
}
