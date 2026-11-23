import { NextResponse } from "next/server";
import { isLive, preview } from "@/server/composio";
import { fail, userFrom } from "../_shared";

// GET /api/connectors/preview?connector=gmail&user=<email>
// Runs one read-only call (latest emails, recent Drive files, upcoming events)
// to prove the connection works.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const user = userFrom(q.get("user"));
  const c = q.get("connector") ?? "";
  if (!user || !isLive(c)) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  try {
    return NextResponse.json({ items: await preview(c, user) });
  } catch (e) {
    return fail(e);
  }
}
