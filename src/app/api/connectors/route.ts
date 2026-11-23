import { NextResponse } from "next/server";
import { composioEnabled, hasPreview, listConnections, LIVE_CONNECTORS } from "@/server/composio";
import { fail, userFrom } from "./_shared";

// GET /api/connectors?user=<email>  → which Google apps this user has connected.
export async function GET(req: Request) {
  const enabled = composioEnabled();
  const previews = LIVE_CONNECTORS.filter(hasPreview);
  if (!enabled) return NextResponse.json({ enabled, live: LIVE_CONNECTORS, previews, connections: {} });

  const user = userFrom(new URL(req.url).searchParams.get("user"));
  if (!user) return NextResponse.json({ error: "Missing user" }, { status: 400 });
  try {
    return NextResponse.json({ enabled, live: LIVE_CONNECTORS, previews, connections: await listConnections(user) });
  } catch (e) {
    return fail(e);
  }
}
