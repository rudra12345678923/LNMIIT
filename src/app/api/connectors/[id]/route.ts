import { NextResponse } from "next/server";
import { removeConnection } from "@/server/composio";
import { fail, userFrom } from "../_shared";

// DELETE /api/connectors/<connectionId>?user=<email> → disconnects it in Composio.
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = userFrom(new URL(req.url).searchParams.get("user"));
  if (!user || !/^[\w-]{3,80}$/.test(id)) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  try {
    await removeConnection(id, user);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
