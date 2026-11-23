"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "@/components/providers";
import { useIntegrations, type ConnectorId } from "@/lib/integrations";

// Browser side of the Composio connectors. Talks only to our own
// /api/connectors routes; the Composio key stays on the server.

export type ConnectionStatus = "INITIALIZING" | "INITIATED" | "ACTIVE" | "FAILED" | "EXPIRED" | "INACTIVE" | "REVOKED";

export interface Connection {
  id: string;
  status: ConnectionStatus;
  since: string;
}

export interface PreviewItem {
  title: string;
  meta?: string;
  href?: string;
}

interface Snapshot {
  enabled: boolean;
  live: ConnectorId[];
  previews: ConnectorId[];
  connections: Partial<Record<ConnectorId, Connection>>;
}

async function call<T>(input: string, init?: RequestInit): Promise<T> {
  const res = await fetch(input, { ...init, headers: { "content-type": "application/json", ...init?.headers } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { error?: string }).error ?? `Request failed (${res.status})`);
  return body as T;
}

export function useConnections() {
  const { email } = useApp();
  const { syncConnected } = useIntegrations();
  const sync = useRef(syncConnected);
  sync.current = syncConnected;
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<ConnectorId | null>(null);

  const refresh = useCallback(async () => {
    try {
      const s = await call<Snapshot>(`/api/connectors?user=${encodeURIComponent(email)}`);
      setSnap(s);
      setError(null);
      if (s.enabled) {
        const active = s.live.filter((c) => s.connections[c]?.status === "ACTIVE");
        sync.current(s.live, active);
      }
    } catch (e) {
      setError((e as Error).message);
      setSnap((prev) => prev ?? { enabled: true, live: ["gmail", "drive", "calendar", "classroom"], previews: [], connections: {} });
    }
  }, [email]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const connect = useCallback(
    async (id: ConnectorId) => {
      setBusy(id);
      setError(null);
      try {
        const { redirectUrl } = await call<{ redirectUrl: string }>("/api/connectors/connect", {
          method: "POST",
          body: JSON.stringify({ connector: id, user: email }),
        });
        window.location.assign(redirectUrl);
      } catch (e) {
        setError((e as Error).message);
        setBusy(null);
      }
    },
    [email],
  );

  const disconnect = useCallback(
    async (id: ConnectorId) => {
      const conn = snap?.connections[id];
      if (!conn) return;
      setBusy(id);
      setError(null);
      try {
        await call(`/api/connectors/${encodeURIComponent(conn.id)}?user=${encodeURIComponent(email)}`, { method: "DELETE" });
        await refresh();
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setBusy(null);
      }
    },
    [snap, email, refresh],
  );

  const loadPreview = useCallback(
    (id: ConnectorId) =>
      call<{ items: PreviewItem[] }>(`/api/connectors/preview?connector=${id}&user=${encodeURIComponent(email)}`).then((r) => r.items),
    [email],
  );

  return { snap, error, busy, email, refresh, connect, disconnect, loadPreview, clearError: () => setError(null) };
}

/** Mounted once in the app so plugins and automations see the real status. */
export function ConnectorSync() {
  useConnections();
  return null;
}
