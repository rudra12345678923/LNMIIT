import { NextResponse } from "next/server";
import { generatePlacement } from "@/server/placement";
import type { PlacementRequest } from "@/lib/generators";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as PlacementRequest | null;
  if (!body?.role) return NextResponse.json({ error: "Choose a role" }, { status: 400 });
  try {
    return NextResponse.json(await generatePlacement(body));
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: `Could not generate questions: ${(e as Error).message}` }, { status: 500 });
  }
}
