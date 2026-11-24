import { NextResponse } from "next/server";
import { ask, type AskRequest } from "@/server/tutor";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as AskRequest | null;
  if (!body?.courseCode || !body.question?.trim()) return NextResponse.json({ error: "Choose a course and type a question" }, { status: 400 });
  try {
    return NextResponse.json(await ask({ ...body, question: body.question.slice(0, 2000) }));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
