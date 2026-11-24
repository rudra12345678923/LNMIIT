"use client";

import clsx from "clsx";
import { forwardRef } from "react";
import type { Role } from "@/lib/types";
import { useApp } from "@/components/providers";
import { useViewer } from "@/lib/viewer";

// Small shared building blocks for the faculty and student tools.

export function Page({ title, subtitle, eyebrow, action, children, wide }: {
  title: string; subtitle?: string; eyebrow?: string; action?: React.ReactNode; children: React.ReactNode; wide?: boolean;
}) {
  const { sample, role } = useViewer();
  return (
    <div className={clsx("mx-auto px-5 pb-20 pt-10 sm:px-8 sm:pt-14", wide ? "max-w-[1180px]" : "max-w-[980px]")}>
      {sample && (
        <p className="no-print mb-5 inline-flex items-center gap-2 rounded-full bg-orange/10 px-3 py-1 text-[12px] font-medium text-orange">
          <span className="size-1.5 rounded-full bg-orange" />
          Sample data: you {role === "faculty" ? "have no classrooms" : "are not in a classroom"} yet, so this shows the demo class
        </p>
      )}
      <header className="flex flex-wrap items-end justify-between gap-4 animate-rise">
        <div>
          {eyebrow && <p className="label mb-3">{eyebrow}</p>}
          <h1 className="font-display text-[32px] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[42px]">{title}</h1>
          {subtitle && <p className="mt-2 max-w-[62ch] text-[15px] leading-relaxed text-ink-2">{subtitle}</p>}
        </div>
        {action}
      </header>
      <div className="mt-8">{children}</div>
    </div>
  );
}

/** Shows children only to the given role; otherwise a short note with a switch link. */
export function RoleOnly({ role, children }: { role: Role; children: React.ReactNode }) {
  const { role: current, setRole } = useApp();
  if (current === role) return <>{children}</>;
  return (
    <div className="mx-auto max-w-[680px] px-5 pt-[20vh] text-center sm:px-8">
      <p className="font-display text-[26px] font-semibold tracking-[-0.02em] text-ink">This area is for {role === "faculty" ? "faculty" : "students"}.</p>
      <button onClick={() => setRole(role)} className="mt-4 text-[14px] text-muted underline underline-offset-4 hover:text-ink">
        Sign in as {role === "faculty" ? "faculty" : "a student"}
      </button>
    </div>
  );
}

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger"; size?: "sm" | "md" };
export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button({ variant = "primary", size = "md", className, ...p }, ref) {
  return (
    <button
      ref={ref}
      {...p}
      className={clsx(
        "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" ? "h-8 px-3 text-[13px]" : "h-10 px-4 text-[14px]",
        variant === "primary" && "bg-brand text-white hover:bg-brand-ink",
        variant === "secondary" && "border border-line-strong bg-surface text-ink hover:bg-sunken",
        variant === "ghost" && "text-ink-2 hover:bg-sunken hover:text-ink",
        variant === "danger" && "text-orange hover:bg-orange/10",
        className,
      )}
    />
  );
});

export const inputCls =
  "w-full rounded-xl border border-line-strong bg-surface px-3 py-2 text-[14px] text-ink outline-none transition-shadow placeholder:text-muted focus:border-brand focus:ring-4 focus:ring-brand/15";

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={clsx("block", className)}>
      <span className="text-[13px] font-medium text-ink-2">{label}</span>
      <div className="mt-1.5">{children}</div>
      {hint && <span className="mt-1 block text-[12px] text-muted">{hint}</span>}
    </label>
  );
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { id: T; label: string; count?: number }[] }) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-xl bg-sunken p-1">
      {items.map((t) => (
        <button
          key={t.id}
          onClick={() => onChange(t.id)}
          className={clsx(
            "h-8 rounded-lg px-3 text-[13.5px] font-medium transition-colors",
            value === t.id ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
          )}
        >
          {t.label}
          {t.count !== undefined && <span className="ml-1.5 font-mono text-[11.5px] text-muted">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Chip({ children, tone = "neutral", className }: { children: React.ReactNode; tone?: "neutral" | "brand" | "orange" | "green"; className?: string }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-medium",
        tone === "neutral" && "bg-sunken text-ink-2",
        tone === "brand" && "bg-brand-soft text-brand-ink",
        tone === "orange" && "bg-orange/10 text-orange",
        tone === "green" && "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="card px-6 py-12 text-center">
      <p className="text-[16px] font-semibold text-ink">{title}</p>
      {children && <div className="mx-auto mt-2 max-w-[48ch] text-[14px] text-ink-2">{children}</div>}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="card px-5 py-4">
      <p className="text-[12.5px] text-muted">{label}</p>
      <p className="mt-1 font-display text-[28px] font-semibold tracking-[-0.02em] text-ink">{value}</p>
      {hint && <p className="text-[12px] text-muted">{hint}</p>}
    </div>
  );
}
