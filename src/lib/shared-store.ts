"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// A shared, browser-only store for data that several people see (attendance,
// accreditation marks, doubts). Like the classroom store it lives in
// localStorage until LNMIIT sign-in and a database are added; this hook is the
// one place to swap for API calls. It also listens for changes from other tabs,
// so a student checking in on one tab shows up live on the faculty tab.

export function useSharedStore<T>(key: string, seed: () => T, canSeed = true) {
  const [data, setData] = useState<T | null>(null);
  const seedRef = useRef(seed);
  seedRef.current = seed;

  useEffect(() => {
    if (data !== null || !canSeed) return;
    let v: T;
    try {
      const raw = localStorage.getItem(key);
      v = raw ? (JSON.parse(raw) as T) : seedRef.current();
    } catch {
      v = seedRef.current();
    }
    setData(v);
  }, [key, data, canSeed]);

  useEffect(() => {
    if (data === null) return;
    try { localStorage.setItem(key, JSON.stringify(data)); } catch {}
  }, [data, key]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== key || !e.newValue) return;
      try { setData(JSON.parse(e.newValue) as T); } catch {}
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [key]);

  const update = useCallback((fn: (v: T) => T) => setData((d) => (d === null ? d : fn(d))), []);
  return [data, update] as const;
}

/** Small deterministic random generator for demo data. */
export function seededRandom(seed: number) {
  let r = seed;
  return () => ((r = (r * 9301 + 49297) % 233280) / 233280);
}
