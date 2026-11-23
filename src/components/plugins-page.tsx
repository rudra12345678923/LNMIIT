"use client";

import Link from "next/link";
import clsx from "clsx";
import { BookOpenCheck, CalendarClock, ClipboardCheck, FileText, ListTodo, Timer, type LucideIcon } from "lucide-react";
import { CONNECTORS, PLUGINS, useIntegrations } from "@/lib/integrations";
import { PageHeader } from "@/components/page-header";

const ICONS: Record<string, LucideIcon> = {
  cif: BookOpenCheck,
  summarizer: FileText,
  planner: ListTodo,
  examprep: ClipboardCheck,
  focus: Timer,
  attendance: CalendarClock,
};

export function PluginsPage() {
  const { installed, togglePlugin, connected, ready } = useIntegrations();
  if (!ready) return null;

  return (
    <div className="mx-auto max-w-[920px] px-5 pb-20 pt-12 sm:px-8">
      <PageHeader title="Plugins" subtitle="Add skills to your assistant. Plugins can be used in chat and inside automations." />

      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        {PLUGINS.map((p) => {
          const Icon = ICONS[p.id] ?? FileText;
          const on = p.builtIn || installed.includes(p.id);
          const missing = (p.needs ?? []).filter((n) => !connected.includes(n));
          return (
            <div key={p.id} className="card flex gap-4 p-5">
              <span className={clsx("grid size-11 shrink-0 place-items-center rounded-xl", on ? "bg-brand-soft text-brand-ink" : "bg-sunken text-ink-2")}>
                <Icon className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-[15.5px] font-semibold text-ink">{p.name}</p>
                  {p.soon ? (
                    <span className="shrink-0 rounded-full bg-sunken px-2.5 py-1 text-[12px] font-medium text-muted">Soon</span>
                  ) : p.builtIn ? (
                    <span className="shrink-0 rounded-full bg-sunken px-2.5 py-1 text-[12px] font-medium text-muted">Built in</span>
                  ) : (
                    <button
                      onClick={() => togglePlugin(p.id)}
                      className={clsx(
                        "shrink-0 rounded-full px-3 py-1 text-[12.5px] font-medium transition-colors",
                        on ? "border border-line text-ink-2 hover:bg-sunken" : "bg-brand text-white hover:bg-brand-ink",
                      )}
                    >
                      {on ? "Remove" : "Add"}
                    </button>
                  )}
                </div>
                <p className="mt-1 text-[14px] leading-relaxed text-ink-2">{p.description}</p>
                {on && missing.length > 0 && (
                  <p className="mt-2 text-[12.5px] text-orange">
                    Needs {missing.map((m) => CONNECTORS.find((c) => c.id === m)?.name).join(", ")}.{" "}
                    <Link href="/connectors" className="underline underline-offset-2">Connect</Link>
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
