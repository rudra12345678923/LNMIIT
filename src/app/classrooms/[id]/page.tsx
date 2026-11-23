import { ClassroomView } from "@/components/classroom-view";

export const metadata = { title: "Classroom · LNMIIT" };

export default async function ClassroomPage({ params }: { params: Promise<{ id: string }> }) {
  return <ClassroomView id={(await params).id} />;
}
