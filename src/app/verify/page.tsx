import type { Metadata } from "next";
import { Suspense } from "react";
import { VerifyForm } from "@/components/auth/VerifyForm";

export const metadata: Metadata = { title: "Verify your email · Coinoisseur", robots: { index: false } };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <VerifyForm />
    </Suspense>
  );
}
