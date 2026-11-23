"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { AlarmClock, BellRing, CalendarCheck, Moon, Play, Plus, Sunrise, Trash2, type LucideIcon } from "lucide-react";
import {
  CONNECTORS, DAY_LABELS, TEMPLATES, describeDays, formatTime, nextRun, useIntegrations,
  type Automation, type ConnectorId, type TemplateId,
} from "@/lib/integrations";
import { ConnectorTile } from "@/components/connectors-page";
import { PageHeader } from "@/components/page-header";
import { timeAgo } from "@/lib/classrooms";

const TEMPLATE_ICONS: Record<TemplateId, LucideIcon> = {
  "evening-plan": Moon,
  "morning-brief": Sunrise,
  "deadline-alert": BellRing,
  "weekly-review": CalendarCheck,
};

export function AutomationsPage() {
  const { automations, ready } = useIntegrations();
  const [creating, setCreating] = useState<TemplateId | "pick" | null>(null);
  if (!ready) return null;

  return (
    <div className="mx-auto max-w-[920px] px-5 pb-20 pt-12 sm:px-8">
      <PageHeader
        title="Automations"
        subtitle="Let the assistant work on a schedule, like a study plan every evening built from what was shared on Google Classroom."
        action={
          !creating && (
            <button onClick={() => setCreating("pick")} className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand px-4 text-[14px] font-medium text-white hover:bg-brand-ink">
              <Plus className="size-4" /> New automation
            </button>
          )
        }
      />

      {creating === "pick" && <TemplatePicker onPick={setCreating} onCancel={() => setCreating(null)} />}
      {creating && creating !== "pick" && <AutomationForm template={creating} onDone={() => setCreating(null)} />}

      <section className="mt-8 space-y-3">
        {automations.length === 0 && !creating && (
          <div className="card py-14 text-center">
            <p className="text-[17px] font-semibold text-ink">No automations yet</p>
            <p className="mt-1 text-[14px] text-muted">Start with the evening study plan. It takes a few seconds to set up.</p>
          </div>
        )}
        {automations.map((a) => <AutomationCard key={a.id} a={a} />)}
      </section>
    </div>
  );
}

function AutomationCard({ a }: { a: Automation }) {
  const { updateAutomation, removeAutomation, connected } = useIntegrations();
  const router = useRouter();
  const Icon = TEMPLATE_ICONS[a.template];
  const missing = a.sources.filter((s) => !connected.includes(s));
  const next = a.enabled ? nextRun(a) : null;

  return (
    <div className="card p-5">
      <div className="flex items-start gap-4">
        <span className={clsx("grid size-11 shrink-0 place-items-center rounded-xl", a.enabled ? "bg-brand-soft text-brand-ink" : "bg-sunken text-muted")}>
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[16px] font-semibold text-ink">{a.name}</p>
              <p className="mt-0.5 text-[13.5px] text-ink-2">
                {describeDays(a.days)} at {formatTime(a.time)}
                {a.deliver.email ? " · in app and by email" : " · in app"}
              </p>
            </div>
            <Switch on={a.enabled} onChange={(v) => updateAutomation(a.id, { enabled: v })} />
          </div>
          <p className="mt-2 text-[14px] leading-relaxed text-ink-2">{TEMPLATES[a.template].description}</p>

          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3 text-[12.5px] text-muted">
            <span className="flex items-center gap-1.5">
              Reads from
              {a.sources.map((s) => <ConnectorTile key={s} id={s} size="sm" />)}
            </span>
            {a.lastRun && <span>Last ran {timeAgo(a.lastRun)}</span>}
            {next && (
              <span className="flex items-center gap-1.5">
                <AlarmClock className="size-3.5" />
                Next: {next.toLocaleDateString("en-IN", { weekday: "short" })} {formatTime(a.time)}
              </span>
            )}
          </div>

          {missing.length > 0 && (
            <p className="mt-3 rounded-xl bg-orange/10 px-3 py-2 text-[13px] text-orange">
              Connect {missing.map((m) => CONNECTORS.find((c) => c.id === m)?.name).join(" and ")} for this to run.{" "}
              <Link href="/connectors" className="font-medium underline underline-offset-2">Open connectors</Link>
            </p>
          )}

          <div className="mt-4 flex items-center gap-2">
            <button
              onClick={() => { updateAutomation(a.id, { lastRun: Date.now() }); router.push("/plan"); }}
              disabled={missing.length > 0}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line px-3 text-[13px] font-medium text-ink-2 transition-colors hover:bg-sunken disabled:opacity-40"
            >
              <Play className="size-3.5" /> Run now
            </button>
            <button
              onClick={() => removeAutomation(a.id)}
              aria-label="Delete automation"
              className="grid size-9 place-items-center rounded-xl text-muted transition-colors hover:bg-sunken hover:text-orange"
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function TemplatePicker({ onPick, onCancel }: { onPick: (t: TemplateId) => void; onCancel: () => void }) {
  return (
    <div className="mt-8 animate-rise">
      <div className="mb-3 flex items-center justify-between px-1">
        <p className="text-[14px] font-medium text-ink-2">Start from a template</p>
        <button onClick={onCancel} className="text-[13px] text-muted hover:text-ink">Cancel</button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {(Object.keys(TEMPLATES) as TemplateId[]).map((t) => {
          const Icon = TEMPLATE_ICONS[t];
          return (
            <button key={t} onClick={() => onPick(t)} className="card group flex gap-4 p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sunken text-ink-2 group-hover:bg-brand-soft group-hover:text-brand-ink">
                <Icon className="size-5" />
              </span>
              <span>
                <span className="block text-[15px] font-semibold text-ink">{TEMPLATES[t].name}</span>
                <span className="mt-0.5 block text-[13.5px] leading-relaxed text-ink-2">{TEMPLATES[t].description}</span>
                <span className="mt-1.5 block text-[12.5px] text-muted">Default {formatTime(TEMPLATES[t].time)}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function AutomationForm({ template, onDone }: { template: TemplateId; onDone: () => void }) {
  const { addAutomation, connected } = useIntegrations();
  const t = TEMPLATES[template];
  const [name, setName] = useState(t.name);
  const [time, setTime] = useState(t.time);
  const [days, setDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [sources, setSources] = useState<ConnectorId[]>(t.sources);
  const [email, setEmail] = useState(false);
  const toggle = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

  const input = "h-10 w-full rounded-xl border border-line bg-surface px-3 text-[14.5px] text-ink outline-none focus:border-brand/60 focus:ring-4 focus:ring-brand/10";

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        addAutomation({ template, name: name.trim() || t.name, time, days, sources, deliver: { app: true, email }, enabled: true });
        onDone();
      }}
      className="card mt-8 p-5 animate-rise sm:p-6"
    >
      <p className="text-[16px] font-semibold text-ink">{t.name}</p>
      <p className="mt-1 text-[14px] text-ink-2">{t.description}</p>

      <div className="mt-5 grid gap-4 sm:grid-cols-[1fr_160px]">
        <label className="block">
          <span className="text-[12.5px] font-medium text-muted">Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} className={`${input} mt-1.5`} />
        </label>
        <label className="block">
          <span className="text-[12.5px] font-medium text-muted">Time</span>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={`${input} mt-1.5`} />
        </label>
      </div>

      <div className="mt-4">
        <span className="text-[12.5px] font-medium text-muted">Repeat on</span>
        <div className="mt-1.5 flex gap-1.5">
          {DAY_LABELS.map((d, i) => (
            <button
              type="button"
              key={i}
              onClick={() => setDays((x) => toggle(x, i))}
              className={clsx("grid size-9 place-items-center rounded-full text-[13px] font-medium transition-colors", days.includes(i) ? "bg-brand text-white" : "bg-sunken text-ink-2 hover:text-ink")}
            >
              {d}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4">
        <span className="text-[12.5px] font-medium text-muted">Read from</span>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {CONNECTORS.filter((c) => !c.soon).map((c) => {
            const on = sources.includes(c.id);
            return (
              <button
                type="button"
                key={c.id}
                onClick={() => setSources((x) => toggle(x, c.id))}
                className={clsx("flex items-center gap-2 rounded-xl border py-1.5 pl-1.5 pr-3 text-[13px] font-medium transition-colors", on ? "border-brand/50 bg-brand-soft text-ink" : "border-line text-ink-2 hover:bg-sunken")}
              >
                <ConnectorTile id={c.id} size="sm" />
                {c.name}
                {!connected.includes(c.id) && <span className="text-[11.5px] font-normal text-orange">not connected</span>}
              </button>
            );
          })}
        </div>
      </div>

      <label className="mt-5 flex items-center justify-between gap-4 rounded-xl bg-sunken px-4 py-3">
        <span>
          <span className="block text-[14px] font-medium text-ink">Also email it to me</span>
          <span className="block text-[12.5px] text-muted">{connected.includes("gmail") ? "Sent to your LNMIIT inbox" : "Needs the Gmail connector"}</span>
        </span>
        <Switch on={email} onChange={setEmail} disabled={!connected.includes("gmail")} />
      </label>

      <div className="mt-6 flex items-center gap-4">
        <button type="submit" disabled={!days.length || !sources.length} className="h-10 rounded-xl bg-brand px-4 text-[14px] font-medium text-white hover:bg-brand-ink disabled:opacity-40">
          Create automation
        </button>
        <button type="button" onClick={onDone} className="text-[14px] text-muted hover:text-ink">Cancel</button>
      </div>
    </form>
  );
}

export function Switch({ on, onChange, disabled }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={(e) => { e.preventDefault(); onChange(!on); }}
      className={clsx("relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-40", on ? "bg-brand" : "bg-line-strong")}
    >
      <span className={clsx("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", on ? "left-[22px]" : "left-0.5")} />
    </button>
  );
}
