import { NextResponse } from "next/server";
import { ingest } from "@/server/okf/ingest";
import { loadKnowledge } from "@/server/knowledge";

export const runtime = "nodejs";
export const maxDuration = 300;

const MAX = 25 * 1024 * 1024;

// A file shared in a classroom (multipart: file, classroomId, classroomName, by).
// If it is a CIF it is added to the knowledge graph and linked to the classroom.
export async function POST(req: Request) {
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file" }, { status: 400 });
  if (file.size > MAX) return NextResponse.json({ error: "File is larger than 25 MB" }, { status: 413 });
  if (!/\.(pdf|docx|txt|md)$/i.test(file.name)) return NextResponse.json({ result: { isCif: false, changed: 0, warnings: ["Only PDF, DOCX and text files are read."] } });

  const by = String(form.get("by") ?? "");
  if (by && !by.toLowerCase().endsWith("@lnmiit.ac.in")) return NextResponse.json({ error: "Only LNMIIT accounts can share" }, { status: 403 });
  const classroomId = String(form.get("classroomId") ?? "");
  try {
    const result = await ingest({
      bytes: new Uint8Array(await file.arrayBuffer()),
      filename: file.name,
      classroom: classroomId ? { id: classroomId, name: String(form.get("classroomName") ?? classroomId) } : undefined,
      by: by || undefined,
    });
    return NextResponse.json({ result, knowledge: result.isCif ? await loadKnowledge() : undefined });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: `Could not read the file: ${(e as Error).message}` }, { status: 500 });
  }
}
