import "server-only";

// Thin client for Composio's REST API (v3.1). Composio holds the Google OAuth
// tokens; this app stores none of them and only asks Composio for:
//   - an auth config per toolkit (Composio-managed Google OAuth by default)
//   - a hosted connect link for a user
//   - that user's connected accounts, and deleting one
//   - running a read-only tool (latest emails, recent Drive files) as a preview
//
// The API key lives in .env.local as COMPOSIO_API_KEY and never reaches the
// browser: every call goes through the /api/connectors routes.

import type { ConnectorId } from "@/lib/integrations";

const BASE = (process.env.COMPOSIO_BASE_URL ?? "https://backend.composio.dev").replace(/\/$/, "") + "/api/v3.1";

export type LiveConnector = Extract<ConnectorId, "gmail" | "drive" | "calendar" | "classroom">;
export const LIVE_CONNECTORS: LiveConnector[] = ["gmail", "drive", "calendar", "classroom"];

/** Composio toolkit slugs to try, in order. */
const TOOLKITS: Record<LiveConnector, string[]> = {
  gmail: ["gmail"],
  drive: ["googledrive"],
  calendar: ["googlecalendar"],
  classroom: ["google_classroom", "googleclassroom"],
};

/** Optional: pin an auth config you made in the Composio dashboard (ac_...). */
const AUTH_CONFIG_ENV: Record<LiveConnector, string> = {
  gmail: "COMPOSIO_AUTH_CONFIG_GMAIL",
  drive: "COMPOSIO_AUTH_CONFIG_DRIVE",
  calendar: "COMPOSIO_AUTH_CONFIG_CALENDAR",
  classroom: "COMPOSIO_AUTH_CONFIG_CLASSROOM",
};

export const isLive = (id: string): id is LiveConnector => (LIVE_CONNECTORS as string[]).includes(id);
export const composioEnabled = () => Boolean(process.env.COMPOSIO_API_KEY?.trim());

export class ComposioError extends Error {
  constructor(message: string, readonly status = 502) {
    super(message);
  }
}

async function api<T>(path: string, init: RequestInit & { query?: Record<string, string | number | undefined> } = {}): Promise<T> {
  const key = process.env.COMPOSIO_API_KEY?.trim();
  if (!key) throw new ComposioError("COMPOSIO_API_KEY is not set in .env.local", 503);

  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(init.query ?? {})) if (v !== undefined && v !== "") url.searchParams.set(k, String(v));

  const res = await fetch(url, {
    ...init,
    headers: { "x-api-key": key, "content-type": "application/json", ...init.headers },
    cache: "no-store",
  });
  const text = await res.text();
  const body = text ? safeJson(text) : null;
  if (!res.ok) {
    const msg = (body as { error?: { message?: string }; message?: string } | null)?.error?.message ?? (body as { message?: string } | null)?.message;
    if (res.status === 401 || res.status === 403) {
      const hint = key.startsWith("ak_") ? "" : " Project API keys start with ak_ (Composio dashboard → Settings → API Keys).";
      throw new ComposioError(`Composio rejected the API key (${res.status}${msg ? `: ${msg}` : ""}).${hint}`, 401);
    }
    throw new ComposioError(msg || `Composio returned ${res.status}`, res.status >= 500 ? 502 : res.status);
  }
  return body as T;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return { message: text.slice(0, 200) };
  }
}

// ---------- auth configs ----------

interface AuthConfigItem {
  id: string;
  status: "ENABLED" | "DISABLED";
  toolkit: { slug: string };
}

const authConfigs = new Map<LiveConnector, Promise<{ id: string; toolkit: string }>>();

/** Finds (or creates once) the Composio auth config for a connector. */
export function authConfigFor(c: LiveConnector) {
  let p = authConfigs.get(c);
  if (!p) {
    p = resolveAuthConfig(c);
    authConfigs.set(c, p);
    p.catch(() => authConfigs.delete(c)); // retry next time
  }
  return p;
}

async function resolveAuthConfig(c: LiveConnector) {
  const pinned = process.env[AUTH_CONFIG_ENV[c]]?.trim();
  if (pinned) return { id: pinned, toolkit: TOOLKITS[c][0] };

  let lastError: unknown;
  for (const slug of TOOLKITS[c]) {
    try {
      const list = await api<{ items: AuthConfigItem[] }>("/auth_configs", { query: { toolkit_slug: slug, limit: 20 } });
      const existing = list.items.find((a) => a.status === "ENABLED" && a.toolkit.slug === slug);
      if (existing) return { id: existing.id, toolkit: slug };

      const created = await api<{ auth_config: { id: string } }>("/auth_configs", {
        method: "POST",
        body: JSON.stringify({ toolkit: { slug }, auth_config: { type: "use_composio_managed_auth" } }),
      });
      return { id: created.auth_config.id, toolkit: slug };
    } catch (e) {
      lastError = e;
      if (e instanceof ComposioError && e.status === 401) throw e;
    }
  }
  throw lastError instanceof Error ? lastError : new ComposioError(`No Composio toolkit found for ${c}`);
}

// ---------- connected accounts ----------

export type ConnectionStatus = "INITIALIZING" | "INITIATED" | "ACTIVE" | "FAILED" | "EXPIRED" | "INACTIVE" | "REVOKED";

interface AccountItem {
  id: string;
  user_id: string;
  status: ConnectionStatus;
  toolkit: { slug: string };
  auth_config: { id: string };
  created_at: string;
  updated_at: string;
}

export interface Connection {
  id: string;
  status: ConnectionStatus;
  since: string;
}

const toConnector = (slug: string): LiveConnector | undefined =>
  LIVE_CONNECTORS.find((c) => TOOLKITS[c].includes(slug));

/** The user's best connection per connector (ACTIVE wins, then newest). */
export async function listConnections(userId: string) {
  const res = await api<{ items: AccountItem[] }>("/connected_accounts", {
    query: { user_ids: userId, limit: 100, order_by: "updated_at", order_direction: "desc" },
  });
  const out: Partial<Record<LiveConnector, Connection>> = {};
  for (const a of res.items) {
    if (a.user_id !== userId) continue;
    const c = toConnector(a.toolkit.slug);
    if (!c) continue;
    const cur = out[c];
    if (!cur || (cur.status !== "ACTIVE" && a.status === "ACTIVE")) out[c] = { id: a.id, status: a.status, since: a.created_at };
  }
  return out;
}

/** A Composio-hosted page where the user picks their Google account. */
export async function createConnectLink(c: LiveConnector, userId: string, callbackUrl: string) {
  const { id } = await authConfigFor(c);
  const link = await api<{ redirect_url: string; connected_account_id: string }>("/connected_accounts/link", {
    method: "POST",
    body: JSON.stringify({ auth_config_id: id, user_id: userId, callback_url: callbackUrl }),
  });
  return { redirectUrl: link.redirect_url, connectionId: link.connected_account_id };
}

/** Deletes a connection, only if it belongs to this user. */
export async function removeConnection(connectionId: string, userId: string) {
  const a = await api<AccountItem>(`/connected_accounts/${encodeURIComponent(connectionId)}`);
  if (a.user_id !== userId) throw new ComposioError("That connection belongs to someone else", 403);
  await api(`/connected_accounts/${encodeURIComponent(connectionId)}`, { method: "DELETE" });
}

// ---------- read-only previews ----------

export interface PreviewItem {
  title: string;
  meta?: string;
  href?: string;
}

const PREVIEW_TOOLS: Partial<Record<LiveConnector, { slug: string; args: () => Record<string, unknown> }>> = {
  gmail: { slug: "GMAIL_FETCH_EMAILS", args: () => ({ user_id: "me", max_results: 5, include_payload: false }) },
  drive: { slug: "GOOGLEDRIVE_FIND_FILE", args: () => ({ page_size: 5, order_by: "modifiedTime desc" }) },
  calendar: {
    slug: "GOOGLECALENDAR_EVENTS_LIST",
    args: () => ({ calendarId: "primary", maxResults: 5, singleEvents: true, orderBy: "startTime", timeMin: new Date().toISOString() }),
  },
};

export const hasPreview = (c: LiveConnector) => Boolean(PREVIEW_TOOLS[c]);

export async function preview(c: LiveConnector, userId: string): Promise<PreviewItem[]> {
  const tool = PREVIEW_TOOLS[c];
  if (!tool) return [];
  const conns = await listConnections(userId);
  const conn = conns[c];
  if (!conn || conn.status !== "ACTIVE") throw new ComposioError("Not connected yet", 409);

  const res = await api<{ data: unknown; error: string | null; successful: boolean }>(`/tools/execute/${tool.slug}`, {
    method: "POST",
    body: JSON.stringify({ connected_account_id: conn.id, user_id: userId, version: "latest", arguments: tool.args() }),
  });
  if (!res.successful) throw new ComposioError(res.error || "The preview call failed");
  return firstArray(res.data).slice(0, 5).map((x) => toItem(c, x));
}

/** Tool responses differ by toolkit; take the first list of objects we find. */
function firstArray(v: unknown, depth = 0): Record<string, unknown>[] {
  if (Array.isArray(v)) return v.filter((x): x is Record<string, unknown> => !!x && typeof x === "object");
  if (!v || typeof v !== "object" || depth > 4) return [];
  for (const key of ["messages", "files", "items", "events", "event_data", "data", "response_data"]) {
    const found = firstArray((v as Record<string, unknown>)[key], depth + 1);
    if (found.length) return found;
  }
  for (const val of Object.values(v)) {
    const found = firstArray(val, depth + 1);
    if (found.length) return found;
  }
  return [];
}

const str = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : undefined);

function toItem(c: LiveConnector, x: Record<string, unknown>): PreviewItem {
  if (c === "gmail") {
    const preview = x.preview as Record<string, unknown> | undefined;
    const sender = str(x.sender) ?? str(x.from);
    return {
      title: str(x.subject) ?? str(preview?.subject) ?? "(no subject)",
      meta: [sender?.replace(/\s*<.*>$/, ""), formatWhen(str(x.messageTimestamp) ?? str(x.date))].filter(Boolean).join(" · "),
      href: str(x.messageId) ? `https://mail.google.com/mail/u/0/#all/${str(x.messageId)}` : undefined,
    };
  }
  if (c === "drive") {
    return {
      title: str(x.name) ?? str(x.title) ?? "Untitled file",
      meta: [mimeLabel(str(x.mimeType)), formatWhen(str(x.modifiedTime))].filter(Boolean).join(" · "),
      href: str(x.webViewLink),
    };
  }
  const start = x.start as Record<string, unknown> | undefined;
  return {
    title: str(x.summary) ?? "Busy",
    meta: formatWhen(str(start?.dateTime) ?? str(start?.date)),
    href: str(x.htmlLink),
  };
}

function formatWhen(s?: string) {
  if (!s) return undefined;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return undefined;
  return d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
}

function mimeLabel(m?: string) {
  if (!m) return undefined;
  if (m.includes("folder")) return "Folder";
  if (m.includes("pdf")) return "PDF";
  if (m.includes("presentation")) return "Slides";
  if (m.includes("spreadsheet")) return "Sheet";
  if (m.includes("document")) return "Doc";
  if (m.startsWith("image/")) return "Image";
  return "File";
}
