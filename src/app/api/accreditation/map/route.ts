import { NextResponse } from "next/server";
import { mapCourse } from "@/server/obe";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { courseCode?: string } | null;
  if (!body?.courseCode) return NextResponse.json({ error: "Choose a course" }, { status: 400 });
  try {
    return NextResponse.json(await mapCourse(body.courseCode));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
