import { notFound } from "next/navigation";
import { CifDocument } from "@/components/cif-document";
import { loadKnowledge } from "@/server/knowledge";

async function find(code: string) {
  const { courses } = await loadKnowledge();
  return courses.find((c) => c.code.toLowerCase() === code.toLowerCase());
}

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }) {
  const cif = await find((await params).code);
  return { title: cif ? `${cif.title} · LNMIIT` : "Course not found" };
}

export default async function CoursePage({ params }: { params: Promise<{ code: string }> }) {
  const cif = await find((await params).code);
  if (!cif) notFound();
  return <CifDocument cif={cif} />;
}
