"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "@/components/providers";

// Per-person data. Everything a faculty member or student creates for
// themselves (workspaces, teaching skills, placement drives, personal calendar
// events) is stored under their own email, so two people never see each
// other's things. Until LNMIIT sign-in and a database are added this lives in
// the browser; the hook is the single place to swap for an API later.

const keyFor = (email: string, key: string) => `u:${email}:${key}`;

export function useUserState<T>(key: string, initial: () => T) {
  const { email } = useApp();
  // The value remembers whose it is, so switching account never writes one
  // person's data under another person's key.
  const [state, setState] = useState<{ owner: string | null; v: T }>(() => ({ owner: null, v: initial() }));
  const init = useRef(initial);

  useEffect(() => {
    let v: T;
    try {
      const raw = localStorage.getItem(keyFor(email, key));
      v = raw ? JSON.parse(raw) : init.current();
    } catch {
      v = init.current();
    }
    setState({ owner: email, v });
  }, [email, key]);

  useEffect(() => {
    if (state.owner !== email) return;
    try { localStorage.setItem(keyFor(email, key), JSON.stringify(state.v)); } catch {}
  }, [state, email, key]);

  const update = useCallback(
    (fn: T | ((v: T) => T)) => setState((s) => ({ ...s, v: typeof fn === "function" ? (fn as (v: T) => T)(s.v) : fn })),
    [],
  );
  return [state.v, update, state.owner === email] as const;
}

export const uid = () => Math.random().toString(36).slice(2, 10);
