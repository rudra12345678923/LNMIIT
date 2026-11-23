import { NextResponse } from "next/server";
import { verifyConcept } from "@/server/okf/ingest";
import { loadKnowledge } from "@/server/knowledge";

// Faculty marks a concept as reviewed (adds an OKF `verified` event).
export async function POST(req: Request) {
  const { id, by } = (await req.json()) as { id?: string; by?: string };
  if (!id || !by?.toLowerCase().endsWith("@lnmiit.ac.in")) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  try {
    await verifyConcept(id, by);
    return NextResponse.json({ knowledge: await loadKnowledge() });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
