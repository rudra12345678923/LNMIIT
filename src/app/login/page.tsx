import { Suspense } from "react";
import { LoginPage } from "@/components/login-page";

export const metadata = { title: "Sign in · LNMIIT" };
export default function Page() {
  return (
    <Suspense fallback={<div className="h-dvh bg-canvas" />}>
      <LoginPage />
    </Suspense>
  );
}
