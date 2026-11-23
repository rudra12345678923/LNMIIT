import { NextResponse } from "next/server";
import { loadKnowledge } from "@/server/knowledge";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await loadKnowledge());
}
