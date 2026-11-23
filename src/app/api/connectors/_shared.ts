import { NextResponse } from "next/server";
import { ComposioError } from "@/server/composio";

/** The signed-in email is the Composio user id (mocked until real sign-in). */
export function userFrom(v: string | null | undefined) {
  const u = v?.trim().toLowerCase();
  return u && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(u) && u.length <= 120 ? u : null;
}

export function fail(e: unknown) {
  const status = e instanceof ComposioError ? e.status : 500;
  const message = e instanceof Error ? e.message : "Something went wrong";
  return NextResponse.json({ error: message }, { status });
}
