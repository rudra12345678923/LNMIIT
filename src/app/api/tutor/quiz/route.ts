import { NextResponse } from "next/server";
import { quiz, type QuizRequest } from "@/server/tutor";

export const runtime = "nodejs";
export const maxDuration = 180;

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as QuizRequest | null;
  if (!body?.courseCode) return NextResponse.json({ error: "Choose a course" }, { status: 400 });
  try {
    return NextResponse.json(await quiz({ courseCode: body.courseCode, topics: body.topics ?? [], count: body.count ?? 8 }));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
