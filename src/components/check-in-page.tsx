"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useApp } from "@/components/providers";
import { useViewer } from "@/lib/viewer";
import { useAttendance, type CheckInResult } from "@/lib/attendance";
import { CheckInResultCard } from "@/components/attendance-page";

// Where the attendance QR code points. Scanning it with a phone camera opens
// this page, which marks the signed-in student present.

export function CheckInPage() {
  const params = useSearchParams();
  const { role } = useApp();
  const { email } = useViewer();
  const { checkIn, ready } = useAttendance();
  const [result, setResult] = useState<CheckInResult | null>(null);
  const done = useRef(false);
  const r = params.get("r") ?? "";
  const t = params.get("t") ?? "";

  useEffect(() => {
    if (!ready || done.current || role !== "student") return;
    done.current = true;
    setResult(checkIn(email, { recordId: r, token: t }));
  }, [ready, role, email, r, t, checkIn]);

  return (
    <div className="mx-auto max-w-[520px] px-5 pt-[16vh] sm:px-8">
      <p className="label">Attendance</p>
      <h1 className="mt-3 font-display text-[30px] font-semibold tracking-[-0.02em] text-ink">{result?.ok ? "You're in." : role === "faculty" ? "This link is for students" : "Checking you in…"}</h1>
      <div className="mt-5">
        {role === "faculty" ? <p className="text-[14px] text-ink-2">Students scan this code to mark themselves present.</p> : result && <CheckInResultCard result={result} />}
      </div>
      <Link href="/attendance" className="mt-6 inline-block text-[14px] text-brand-ink underline underline-offset-4">See my attendance</Link>
    </div>
  );
}
