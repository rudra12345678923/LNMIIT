"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { Check, FileText, Megaphone, Moon, NotebookPen, Paperclip, Settings2 } from "lucide-react";
import { buildPlan, dueLabel, to12h, type FeedKind } from "@/lib/plan";
import { useIntegrations } from "@/lib/integrations";
import { ConnectorTile } from "@/components/connectors-page";

const KIND_ICON: Record<FeedKind, typeof FileText> = { assignment: NotebookPen, material: FileText, announcement: Megaphone };
const KIND_LABEL: Record<FeedKind, string> = { assignment: "Assignment", material: "Material", announcement: "Announcement" };
const PRIORITY = {
  high: "bg-orange/10 text-orange",
  medium: "bg-brand-soft text-brand-ink",
  low: "bg-sunken text-muted",
};

const hrs = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}` : `${min} min`);

export function PlanPage() {
  const { connected, automations, ready } = useIntegrations();
  const plan = useMemo(() => buildPlan(), []);
  const [done, setDone] = useState<string[]>([]);

  useEffect(() => {
    try { setDone(JSON.parse(localStorage.getItem("plan-done") ?? "[]")); } catch {}
  }, []);
  const toggle = (id: string) =>
    setDone((d) => {
      const next = d.includes(id) ? d.filter((x) => x !== id) : [...d, id];
      try { localStorage.setItem("plan-done", JSON.stringify(next)); } catch {}
      return next;
    });

  if (!ready) return null;

  if (!connected.includes("classroom")) {
    return (
      <div className="mx-auto max-w-[560px] px-5 pt-[16vh] text-center">
        <span className="mx-auto grid w-fit"><ConnectorTile id="classroom" /></span>
        <h1 className="mt-5 text-[24px] font-semibold tracking-[-0.02em] text-ink">Connect Google Classroom to get your plan</h1>
        <p className="mt-2 text-[14.5px] text-ink-2">Your evening plan is built from the assignments, announcements and material shared in your classes.</p>
        <Link href="/connectors" className="mt-6 inline-flex h-10 items-center rounded-xl bg-brand px-4 text-[14px] font-medium text-white hover:bg-brand-ink">Open connectors</Link>
      </div>
    );
  }

  const evening = automations.find((a) => a.template === "evening-plan");
  const left = plan.todos.filter((t) => !done.includes(t.id));
  const minutesLeft = left.reduce((s, t) => s + t.estimateMin, 0);
  const today = new Date();

  return (
    <div className="mx-auto max-w-[1040px] px-5 pb-20 pt-10 sm:px-8">
      <header className="animate-rise">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 rounded-full bg-[#1e2a44] px-3 py-1 text-[12.5px] font-medium text-white">
            <Moon className="size-3.5" /> Evening plan · {today.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short" })}, 9:00 PM
          </span>
          <Link href="/automations" className="inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink">
            <Settings2 className="size-3.5" /> {evening ? "Edit schedule" : "Set up daily plan"}
          </Link>
        </div>
        <h1 className="mt-4 font-display text-[32px] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[40px]">
          {left.length ? `${left.length} things for tomorrow` : "You're all caught up"}
        </h1>
        <p className="mt-2 max-w-[62ch] text-[15px] leading-relaxed text-ink-2">
          {plan.newToday.length} new posts across {plan.byCourse.length} classes today. About {hrs(minutesLeft)} of work left, with the most urgent first.
        </p>
      </header>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_320px]">
        {/* To-dos */}
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <h2 className="text-[15px] font-semibold text-ink">To-do</h2>
            <span className="text-[12.5px] text-muted">{done.length}/{plan.todos.length} done</span>
          </div>
          <ul>
            {plan.todos.map((t) => {
              const isDone = done.includes(t.id);
              return (
                <li key={t.id} className="flex gap-3.5 border-b border-line px-5 py-4 last:border-b-0">
                  <button
                    onClick={() => toggle(t.id)}
                    aria-label={isDone ? "Mark as not done" : "Mark as done"}
                    className={clsx(
                      "mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border transition-colors",
                      isDone ? "border-brand bg-brand text-white" : "border-line-strong hover:border-brand",
                    )}
                  >
                    {isDone && <Check className="size-3.5" strokeWidth={3} />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className={clsx("text-[15px] font-medium", isDone ? "text-muted line-through" : "text-ink")}>{t.title}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12.5px] text-muted">
                      <span className="font-mono text-brand-ink">{t.course}</span>
                      <span>{t.why}</span>
                      <span>~{hrs(t.estimateMin)}</span>
                    </div>
                  </div>
                  <span className={clsx("h-fit shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-medium", PRIORITY[t.priority])}>
                    {dueLabel(t.dueInHours)}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Tomorrow */}
        <aside className="card h-fit p-5">
          <h2 className="text-[15px] font-semibold text-ink">Suggested plan for tomorrow</h2>
          <p className="mt-0.5 text-[12.5px] text-muted">Fits around your classes</p>
          <ol className="relative mt-4 space-y-3 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-line">
            {plan.schedule.map((b) => (
              <li key={b.start} className="relative pl-6">
                <span className={clsx("absolute left-0 top-1.5 size-[11px] rounded-full border-2 border-surface", b.course ? "bg-brand" : "bg-line-strong")} />
                <p className="font-mono text-[11.5px] text-muted">{to12h(b.start)} to {to12h(b.end)}</p>
                <p className="text-[14px] font-medium text-ink">{b.title}</p>
              </li>
            ))}
          </ol>
          <button disabled className="mt-5 h-9 w-full rounded-xl bg-sunken text-[13px] font-medium text-muted" title="Needs the Google Calendar connector">
            Add to Google Calendar
          </button>
        </aside>
      </div>

      {/* What was shared */}
      <section className="mt-10">
        <h2 className="px-1 text-[17px] font-semibold text-ink">What was shared today</h2>
        <p className="mt-0.5 px-1 text-[13.5px] text-muted">Summarised from Google Classroom and the files attached in Drive</p>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {plan.byCourse.map((g) => (
            <div key={g.course} className="card p-5">
              <p className="font-mono text-[12px] text-brand-ink">{g.course}</p>
              <p className="text-[16px] font-semibold text-ink">{g.courseName}</p>
              <ul className="mt-3 space-y-3">
                {g.items.map((f) => {
                  const Icon = KIND_ICON[f.kind];
                  return (
                    <li key={f.id} className="rounded-xl bg-sunken p-3.5">
                      <p className="flex items-center gap-2 text-[12px] font-medium text-muted">
                        <Icon className="size-3.5" /> {KIND_LABEL[f.kind]} · {f.postedHoursAgo} h ago
                      </p>
                      <p className="mt-1 text-[14px] font-medium text-ink">{f.title}</p>
                      <p className="mt-1 text-[13.5px] leading-relaxed text-ink-2">{f.summary}</p>
                      {f.attachments && (
                        <p className="mt-2 flex flex-wrap gap-1.5">
                          {f.attachments.map((a) => (
                            <span key={a} className="inline-flex items-center gap-1 rounded-lg bg-surface px-2 py-0.5 font-mono text-[11.5px] text-ink-2 ring-1 ring-line">
                              <Paperclip className="size-3" /> {a}
                            </span>
                          ))}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <p className="mt-8 text-center text-[12px] text-muted">Sample data for now. This will use your real Google Classroom once sign-in is connected.</p>
    </div>
  );
}
