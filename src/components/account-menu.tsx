"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { useRouter } from "next/navigation";
import { ChevronDown, Contrast, GraduationCap, LogOut, Moon, Presentation, Settings, UserRoundCog } from "lucide-react";
import { useApp } from "@/components/providers";
import type { Role } from "@/lib/types";

const DEPT_FROM_ROLL: Record<string, string> = { ucs: "CSE", ucc: "CCE", uec: "ECE", ume: "MME", dcs: "CSE", pcs: "CSE" };

/** Turn an LNMIIT email into a display name + subtitle. Real names come from Google sign-in later. */
export function describeUser(email: string, role: Role) {
  const local = email.split("@")[0];
  const roll = local.match(/^(\d{2})([a-z]{3})(\d{3})$/i);
  if (roll) {
    const dept = DEPT_FROM_ROLL[roll[2].toLowerCase()];
    return {
      name: local.toUpperCase(),
      initials: roll[2].slice(1, 3).toUpperCase(),
      subtitle: ["Student", dept && `${dept} '${roll[1]}`].filter(Boolean).join(" · "),
    };
  }
  const parts = local.split(/[._-]+/).filter(Boolean);
  const name = parts.map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
  return {
    name,
    initials: (parts[0]?.[0] ?? "?").toUpperCase() + (parts[1]?.[0] ?? "").toUpperCase(),
    subtitle: role === "faculty" ? "Faculty" : "Student",
  };
}

export function AccountMenu() {
  const { role, email, signOut, dark, toggleDark } = useApp();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const leave = (to: string) => { setOpen(false); signOut(); router.replace(to); };
  const ref = useRef<HTMLDivElement>(null);
  const me = describeUser(email, role);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <div ref={ref} className="relative mt-auto">
      {open && (
        <div className="card absolute bottom-[calc(100%+10px)] left-0 z-30 w-[284px] overflow-hidden !rounded-2xl !shadow-[0_20px_48px_-12px_rgba(16,24,40,0.28)] animate-rise">
          <div className="p-3">
            <p className="px-1 pb-2 text-[12px] font-medium text-muted">Signed in as</p>
            <div className="flex items-center gap-3 rounded-xl border border-line p-2.5">
              <Avatar initials={me.initials} />
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-[14px] font-semibold text-ink">{me.name}</span>
                <span className="mt-0.5 block truncate text-[12px] text-muted">{email}</span>
              </span>
              <span className="ml-auto flex shrink-0 items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 text-[11.5px] font-medium capitalize text-brand-ink">
                {role === "student" ? <GraduationCap className="size-3.5" /> : <Presentation className="size-3.5" />}
                {role}
              </span>
            </div>
          </div>

          <div className="border-t border-line p-1.5">
            <button
              onClick={toggleDark}
              className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-[14px] text-ink transition-colors hover:bg-sunken"
            >
              <span className="flex items-center gap-3"><Contrast className="size-[18px] text-ink-2" />Theme</span>
              <ThemeSwitch dark={dark} />
            </button>
            <Item icon={UserRoundCog} onClick={() => leave(`/login?as=${role === "student" ? "faculty" : "student"}`)}>Switch account</Item>
            <Item icon={Settings} disabled hint="Soon">Settings</Item>
            <Item icon={LogOut} onClick={() => leave("/login")}>Log out</Item>
          </div>
        </div>
      )}

      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 rounded-2xl border border-[#d7e9f7] bg-gradient-to-r from-[#dff0fb] via-[#eef6fc] to-white p-2.5 text-left transition-shadow hover:shadow-md dark:border-line dark:from-[#16293a] dark:via-[#182432] dark:to-surface"
      >
        <Avatar initials={me.initials} />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-[14px] font-semibold text-ink">{me.name}</span>
          <span className="mt-0.5 block truncate text-[12px] text-ink-2">{me.subtitle}</span>
        </span>
        <ChevronDown className={clsx("size-4 shrink-0 text-ink-2 transition-transform", open && "rotate-180")} />
      </button>
    </div>
  );
}

function Avatar({ initials }: { initials: string }) {
  return (
    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white text-[13px] font-semibold text-ink shadow-[0_0_0_1px_var(--line)] dark:bg-sunken">
      {initials}
    </span>
  );
}

/** Pill switch with a sun/moon knob, in the spirit of the reference design. */
function ThemeSwitch({ dark }: { dark: boolean }) {
  return (
    <span
      className={clsx(
        "relative h-7 w-14 overflow-hidden rounded-full transition-colors duration-300",
        dark ? "bg-[#1e2a44]" : "bg-gradient-to-r from-[#8fd0f5] to-[#cfe9fb]",
      )}
    >
      {dark ? (
        <>
          <span className="absolute left-2 top-1.5 size-[3px] rounded-full bg-white/80" />
          <span className="absolute left-4 top-4 size-[2px] rounded-full bg-white/60" />
          <span className="absolute left-6 top-2 size-[2px] rounded-full bg-white/70" />
        </>
      ) : (
        <span className="absolute right-1.5 top-3.5 h-2.5 w-6 rounded-full bg-white/90" />
      )}
      <span
        className={clsx(
          "absolute top-1 size-5 rounded-full shadow transition-all duration-300",
          dark ? "left-8 bg-[#e8edf5] shadow-[inset_-4px_-2px_0_#c4cddc]" : "left-1 bg-[#ffc83d]",
        )}
      />
    </span>
  );
}

function Item({ icon: Icon, children, onClick, disabled, hint }: { icon: typeof Moon; children: React.ReactNode; onClick?: () => void; disabled?: boolean; hint?: string }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-[14px] text-ink transition-colors hover:bg-sunken disabled:cursor-default disabled:text-muted disabled:hover:bg-transparent"
    >
      <span className="flex items-center gap-3"><Icon className="size-[18px] text-ink-2" />{children}</span>
      {hint && <span className="font-mono text-[10.5px] text-muted">{hint}</span>}
    </button>
  );
}
