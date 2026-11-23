import { NextResponse } from "next/server";
import { fileToText } from "@/server/okf/parse-cif";

export const runtime = "nodejs";

const MAX = 10 * 1024 * 1024;

// Reads a PDF, DOCX or text file and returns its text. Used for resumes,
// job descriptions and previous placement papers. Nothing is stored.
export async function POST(req: Request) {
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file" }, { status: 400 });
  if (file.size > MAX) return NextResponse.json({ error: "File is larger than 10 MB" }, { status: 413 });
  if (!/\.(pdf|docx|txt|md)$/i.test(file.name)) return NextResponse.json({ error: "Use a PDF, DOCX or text file" }, { status: 415 });
  try {
    const text = (await fileToText(new Uint8Array(await file.arrayBuffer()), file.name)).replace(/\n{3,}/g, "\n\n").trim();
    return NextResponse.json({ name: file.name, text });
  } catch (e) {
    return NextResponse.json({ error: `Could not read ${file.name}: ${(e as Error).message}` }, { status: 500 });
  }
}
