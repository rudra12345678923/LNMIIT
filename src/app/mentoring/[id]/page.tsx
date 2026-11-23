import { ConnectionPage } from "@/components/connection-page";

export const metadata = { title: "Mentoring · LNMIIT" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ConnectionPage id={id} />;
}
