"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import {
  AlertCircle,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  GraduationCap,
  HardDrive,
  KeyRound,
  Landmark,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
  X,
  type LucideIcon,
} from "lucide-react";
import { CONNECTORS, useIntegrations, type Connector, type ConnectorId } from "@/lib/integrations";
import { useConnections, type Connection, type PreviewItem } from "@/lib/connections";
import { PageHeader } from "@/components/page-header";

export const CONNECTOR_ICONS: Record<ConnectorId, LucideIcon> = {
  classroom: GraduationCap,
  gmail: Mail,
  drive: HardDrive,
  calendar: CalendarDays,
  erp: Landmark,
};

export function ConnectorTile({ id, size = "md" }: { id: ConnectorId; size?: "sm" | "md" }) {
  const c = CONNECTORS.find((x) => x.id === id)!;
  const Icon = CONNECTOR_ICONS[id];
  return (
    <span className={clsx("grid shrink-0 place-items-center rounded-xl", c.color, size === "sm" ? "size-7 rounded-lg" : "size-11")}>
      <Icon className={size === "sm" ? "size-3.5" : "size-5"} />
    </span>
  );
}

const PREVIEW_LABEL: Partial<Record<ConnectorId, string>> = {
  gmail: "Latest emails",
  drive: "Recently changed files",
  calendar: "Coming up",
};

type Phase = "off" | "pending" | "on" | "broken";

function phaseOf(conn?: Connection): Phase {
  if (!conn) return "off";
  if (conn.status === "ACTIVE") return "on";
  if (conn.status === "INITIATED" || conn.status === "INITIALIZING") return "pending";
  return "broken";
}

export function ConnectorsPage() {
  const { connected, toggleConnector, ready } = useIntegrations();
  const { snap, error, busy, email, connect, disconnect, loadPreview, refresh, clearError } = useConnections();
  const [notice, setNotice] = useState<{ id: ConnectorId; ok: boolean } | null>(null);

  // Back from Composio's Google sign-in: /connectors?connected=gmail&status=success
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const id = q.get("connected") as ConnectorId | null;
    if (!id || !CONNECTORS.some((c) => c.id === id)) return;
    const status = (q.get("status") ?? "success").toLowerCase();
    setNotice({ id, ok: status === "success" || status === "active" });
    window.history.replaceState(null, "", "/connectors");
    const t = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(t);
  }, []);

  if (!ready || !snap) return null;
  const live = snap.enabled;

  return (
    <div className="mx-auto max-w-[920px] px-5 pb-20 pt-12 sm:px-8">
      <PageHeader
        title="Connectors"
        subtitle="Connect your Google account so the assistant and your automations can read what's shared in class."
        action={<ModePill live={live} />}
      />

      <div className="mt-6 space-y-2.5">
        {!live && (
          <Banner tone="brand" icon={KeyRound}>
            <span className="font-medium text-ink">Demo mode.</span> Add <code className="rounded-md bg-surface px-1.5 py-0.5 font-mono text-[12px]">COMPOSIO_API_KEY</code> to{" "}
            <code className="rounded-md bg-surface px-1.5 py-0.5 font-mono text-[12px]">.env.local</code> and restart the dev server to connect real Google accounts. Until then the buttons below only switch sample data on and off.
          </Banner>
        )}
        {notice && (
          <Banner tone={notice.ok ? "ok" : "warn"} icon={notice.ok ? Check : AlertCircle} onClose={() => setNotice(null)}>
            {notice.ok
              ? `${CONNECTORS.find((c) => c.id === notice.id)!.name} is connected. Plugins and automations that need it are ready.`
              : `Google sign-in for ${CONNECTORS.find((c) => c.id === notice.id)!.name} didn't finish. Try connecting again.`}
          </Banner>
        )}
        {error && (
          <Banner tone="warn" icon={AlertCircle} onClose={clearError}>
            {error}
          </Banner>
        )}
      </div>

      {live && (
        <p className="mt-5 text-[13px] text-muted">
          Connecting as <span className="font-medium text-ink-2">{email}</span>. Google will ask which account to use.
        </p>
      )}

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {CONNECTORS.map((c) => {
          const isLive = live && snap.live.includes(c.id);
          const conn = isLive ? snap.connections[c.id] : undefined;
          const phase: Phase = isLive ? phaseOf(conn) : connected.includes(c.id) ? "on" : "off";
          return (
            <ConnectorCard
              key={c.id}
              c={c}
              phase={phase}
              since={conn?.since}
              busy={busy === c.id}
              canPreview={isLive && phase === "on" && snap.previews.includes(c.id)}
              loadPreview={() => loadPreview(c.id)}
              onConnect={() => (isLive ? connect(c.id) : toggleConnector(c.id))}
              onDisconnect={() => (isLive ? disconnect(c.id) : toggleConnector(c.id))}
              onRefresh={refresh}
            />
          );
        })}
      </div>

      <p className="mt-6 flex items-start gap-2 text-[13px] text-muted">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" />
        Sign-in happens on Google&apos;s own page through Composio, so this app never sees your password or tokens. Previews are read-only, and you can disconnect any time.
      </p>
    </div>
  );
}

function ModePill({ live }: { live: boolean }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[12.5px] font-medium",
        live ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300" : "bg-sunken text-muted",
      )}
    >
      <span className={clsx("size-1.5 rounded-full", live ? "bg-emerald-500" : "bg-line-strong")} />
      {live ? "Live via Composio" : "Sample data"}
    </span>
  );
}

function Banner({
  tone,
  icon: Icon,
  children,
  onClose,
}: {
  tone: "brand" | "ok" | "warn";
  icon: LucideIcon;
  children: React.ReactNode;
  onClose?: () => void;
}) {
  return (
    <div
      className={clsx(
        "flex items-start gap-3 rounded-2xl px-4 py-3 text-[13.5px] leading-relaxed animate-rise",
        tone === "brand" && "bg-brand-soft text-ink-2",
        tone === "ok" && "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200",
        tone === "warn" && "bg-orange/10 text-ink-2",
      )}
    >
      <Icon
        className={clsx(
          "mt-0.5 size-4 shrink-0",
          tone === "brand" && "text-brand-ink",
          tone === "ok" && "text-emerald-600 dark:text-emerald-300",
          tone === "warn" && "text-orange",
        )}
      />
      <div className="min-w-0 flex-1">{children}</div>
      {onClose && (
        <button onClick={onClose} aria-label="Dismiss" className="-mr-1 grid size-6 shrink-0 place-items-center rounded-lg text-muted hover:bg-black/5 dark:hover:bg-white/10">
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}

function StatusBadge({ phase, soon }: { phase: Phase; soon?: boolean }) {
  if (soon) return <span className="rounded-full bg-sunken px-2.5 py-1 text-[12px] font-medium text-muted">Coming soon</span>;
  if (phase === "on")
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[12px] font-medium text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
        <Check className="size-3.5" /> Connected
      </span>
    );
  if (phase === "pending")
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-2.5 py-1 text-[12px] font-medium text-brand-ink">
        <span className="size-1.5 animate-pulse rounded-full bg-brand" /> Finishing sign-in
      </span>
    );
  if (phase === "broken")
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-orange/10 px-2.5 py-1 text-[12px] font-medium text-orange">
        <AlertCircle className="size-3.5" /> Needs reconnecting
      </span>
    );
  return null;
}

function ConnectorCard({
  c,
  phase,
  since,
  busy,
  canPreview,
  loadPreview,
  onConnect,
  onDisconnect,
  onRefresh,
}: {
  c: Connector;
  phase: Phase;
  since?: string;
  busy: boolean;
  canPreview: boolean;
  loadPreview: () => Promise<PreviewItem[]>;
  onConnect: () => void;
  onDisconnect: () => void;
  onRefresh: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<PreviewItem[] | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const togglePreview = async () => {
    const next = !open;
    setOpen(next);
    if (!next || items) return;
    setLoading(true);
    setPreviewError(null);
    try {
      setItems(await loadPreview());
    } catch (e) {
      setPreviewError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={clsx("card flex flex-col p-5 transition-shadow", phase === "on" && "ring-1 ring-emerald-500/15")}>
      <div className="flex items-start justify-between gap-3">
        <ConnectorTile id={c.id} />
        <StatusBadge phase={phase} soon={c.soon} />
      </div>
      <p className="mt-4 text-[16px] font-semibold text-ink">{c.name}</p>
      <p className="mt-1 text-[14px] leading-relaxed text-ink-2">{c.description}</p>
      <ul className="mt-3 space-y-1">
        {c.reads.map((r) => (
          <li key={r} className="flex items-center gap-2 text-[12.5px] text-muted">
            <span className="size-1 rounded-full bg-line-strong" />
            {r}
          </li>
        ))}
      </ul>

      {canPreview && open && (
        <div className="mt-4 rounded-xl bg-sunken p-1.5 animate-rise">
          <p className="px-2.5 pb-1 pt-1.5 text-[11.5px] font-medium uppercase tracking-[0.06em] text-muted">{PREVIEW_LABEL[c.id]}</p>
          {loading ? (
            <div className="space-y-1.5 p-1.5">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-9 animate-pulse rounded-lg bg-surface" />
              ))}
            </div>
          ) : previewError ? (
            <p className="px-2.5 py-2 text-[13px] text-orange">{previewError}</p>
          ) : items?.length ? (
            <ul>
              {items.map((it, i) => (
                <li key={i}>
                  <a
                    href={it.href}
                    target="_blank"
                    rel="noreferrer"
                    className={clsx("group flex items-center gap-3 rounded-lg px-2.5 py-2", it.href && "hover:bg-surface")}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-medium text-ink">{it.title}</span>
                      {it.meta && <span className="block truncate text-[12px] text-muted">{it.meta}</span>}
                    </span>
                    {it.href && <ArrowUpRight className="size-3.5 shrink-0 text-muted opacity-0 transition-opacity group-hover:opacity-100" />}
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-2.5 py-2 text-[13px] text-muted">Nothing here yet.</p>
          )}
        </div>
      )}

      <div className="mt-5 flex-1" />

      {!c.soon && (
        <div className="flex items-center gap-2">
          {phase === "on" ? (
            <>
              {canPreview && (
                <button
                  onClick={togglePreview}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-soft text-[14px] font-medium text-brand-ink transition-colors hover:bg-brand/15"
                >
                  {open ? "Hide" : PREVIEW_LABEL[c.id]}
                  <ChevronDown className={clsx("size-4 transition-transform", open && "rotate-180")} />
                </button>
              )}
              <button
                onClick={onDisconnect}
                disabled={busy}
                className={clsx(
                  "inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-line px-4 text-[14px] font-medium text-ink-2 transition-colors hover:bg-sunken disabled:opacity-60",
                  !canPreview && "flex-1",
                )}
              >
                {busy && <Loader2 className="size-4 animate-spin" />}
                Disconnect
              </button>
            </>
          ) : phase === "pending" ? (
            <>
              <button
                onClick={onRefresh}
                className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-line text-[14px] font-medium text-ink-2 hover:bg-sunken"
              >
                <RefreshCw className="size-4" /> Check again
              </button>
              <ConnectButton busy={busy} onClick={onConnect} label="Start over" compact />
            </>
          ) : (
            <ConnectButton busy={busy} onClick={onConnect} label={phase === "broken" ? "Reconnect with Google" : "Connect with Google"} />
          )}
        </div>
      )}

      {phase === "on" && since && (
        <p className="mt-2.5 text-center text-[11.5px] text-muted">
          Connected {new Date(since).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
        </p>
      )}
    </div>
  );
}

function ConnectButton({ busy, onClick, label, compact }: { busy: boolean; onClick: () => void; label: string; compact?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={busy}
      className={clsx(
        "inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-brand text-[14px] font-medium text-white transition-colors hover:bg-brand-ink disabled:opacity-70",
        compact ? "px-4" : "flex-1",
      )}
    >
      {busy ? <Loader2 className="size-4 animate-spin" /> : <GoogleMark />}
      {busy ? "Opening Google…" : label}
    </button>
  );
}

function GoogleMark() {
  return (
    <span className="grid size-5 place-items-center rounded-full bg-white">
      <svg viewBox="0 0 24 24" className="size-3" aria-hidden>
        <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z" />
        <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" />
        <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8l4-3.1z" />
        <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z" />
      </svg>
    </span>
  );
}
