import { WorkspaceView } from "@/components/workspaces";

export const metadata = { title: "Workspace · LNMIIT" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <WorkspaceView id={id} />;
}
