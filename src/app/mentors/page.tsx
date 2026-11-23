import { Suspense } from "react";
import { MentorsPage } from "@/components/mentors-page";

export const metadata = { title: "Find a mentor · LNMIIT" };
export default function Page() {
  return <Suspense><MentorsPage /></Suspense>;
}
