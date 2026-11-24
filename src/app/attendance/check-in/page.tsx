import { Suspense } from "react";
import { CheckInPage } from "@/components/check-in-page";

export const metadata = { title: "Check in · LNMIIT" };
export default function Page() {
  return <Suspense><CheckInPage /></Suspense>;
}
