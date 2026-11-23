"use client";

import clsx from "clsx";
import { Bell } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useMentoring, useMyMentoring } from "@/lib/mentoring";

function ago(t: number) {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? "yesterday" : `${d} days ago`;
}

/** Bell with unread count. Faculty get mentoring requests; students get replies and shared files. */
export function NotificationBell({ align = "left" }: { align?: "left" | "right" }) {
  const { notifications, unread, role, faculty } = useMyMentoring();
  const { markRead } = useMentoring();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const list = notifications.slice(0, 12);
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={unread ? `${unread} unread notifications` : "Notifications"}
        className="relative grid size-9 place-items-center rounded-xl text-ink-2 transition-colors hover:bg-sunken hover:text-ink"
      >
        <Bell className="size-[18px]" />
        {unread > 0 && (
          <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-orange px-1 text-[10px] font-semibold leading-none text-white">{unread > 9 ? "9+" : unread}</span>
        )}
      </button>
      {open && (
        <div className={clsx("card absolute top-11 z-40 w-[320px] overflow-hidden !rounded-2xl !shadow-[0_20px_48px_-12px_rgba(16,24,40,0.28)] animate-rise", align === "left" ? "left-0" : "right-0")}>
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-[14px] font-semibold text-ink">Notifications</p>
            {unread > 0 && <button className="text-[12.5px] text-brand-ink hover:underline" onClick={() => markRead(notifications.map((n) => n.id))}>Mark all read</button>}
          </div>
          {list.length ? (
            <ul className="max-h-[360px] overflow-y-auto">
              {list.map((n) => (
                <li key={n.id}>
                  <button
                    onClick={() => { markRead([n.id]); setOpen(false); router.push(n.href); }}
                    className="flex w-full gap-3 border-b border-line px-4 py-3 text-left last:border-0 hover:bg-sunken"
                  >
                    <span className={clsx("mt-1.5 size-2 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-orange")} />
                    <span className="min-w-0">
                      <span className={clsx("block text-[13.5px] leading-snug", n.read ? "text-ink-2" : "text-ink")}>{n.text}</span>
                      <span className="mt-0.5 block text-[11.5px] text-muted">{ago(n.createdAt)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-6 text-center text-[13px] text-muted">
              {role === "faculty" && !faculty ? "Link your faculty profile on the Mentoring page to get student requests." : "Nothing new yet."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
