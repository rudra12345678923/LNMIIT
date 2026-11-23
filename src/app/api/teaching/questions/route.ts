import { NextResponse } from "next/server";
import { generateQuestions } from "@/server/teaching";
import type { QuestionRequest } from "@/lib/generators";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as QuestionRequest | null;
  if (!body?.courseCode) return NextResponse.json({ error: "Choose a course" }, { status: 400 });
  try {
    return NextResponse.json(await generateQuestions(body));
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: `Could not generate questions: ${(e as Error).message}` }, { status: 500 });
  }
}
