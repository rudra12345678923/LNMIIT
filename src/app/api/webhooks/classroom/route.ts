import { NextResponse } from "next/server";
import { ingest } from "@/server/okf/ingest";

// Google Classroom → knowledge graph.
//
// When Google sign-in is connected, a Classroom push notification (via Pub/Sub)
// says "new courseWorkMaterial in course X". The handler then fetches the
// attached Drive file with the teacher's token and calls `ingest` exactly like
// a manual share. Until OAuth exists, this endpoint accepts the file directly
// so the flow can be tested:
//   POST { classroomId, classroomName, filename, base64 }  with header x-webhook-secret
export async function POST(req: Request) {
  const secret = process.env.CLASSROOM_WEBHOOK_SECRET;
  if (!secret || req.headers.get("x-webhook-secret") !== secret)
    return NextResponse.json({ error: "Set CLASSROOM_WEBHOOK_SECRET and send it as x-webhook-secret" }, { status: 401 });
  const body = (await req.json()) as { classroomId?: string; classroomName?: string; filename?: string; base64?: string };
  if (!body.filename || !body.base64) return NextResponse.json({ error: "filename and base64 are required" }, { status: 400 });
  const result = await ingest({
    bytes: Buffer.from(body.base64, "base64"),
    filename: body.filename,
    classroom: body.classroomId ? { id: body.classroomId, name: body.classroomName ?? body.classroomId } : undefined,
  });
  return NextResponse.json({ result });
}
