import type { Metadata } from "next";
import { Suspense } from "react";
import { ForgotForm } from "@/components/auth/ForgotForm";

export const metadata: Metadata = { title: "Reset your password · Coinoisseur", robots: { index: false } };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <ForgotForm />
    </Suspense>
  );
}
