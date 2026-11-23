import { NextResponse } from "next/server";
import { createConnectLink, isLive } from "@/server/composio";
import { fail, userFrom } from "../_shared";

// POST /api/connectors/connect { connector, user } → { redirectUrl }
// The browser goes to Composio's hosted Google sign-in, then back to /connectors.
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { connector?: string; user?: string };
  const user = userFrom(body.user);
  if (!user || !body.connector || !isLive(body.connector)) return NextResponse.json({ error: "Bad request" }, { status: 400 });

  const back = new URL("/connectors", req.url);
  back.searchParams.set("connected", body.connector);
  try {
    return NextResponse.json(await createConnectLink(body.connector, user, back.toString()));
  } catch (e) {
    return fail(e);
  }
}
