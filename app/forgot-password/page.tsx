import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Reset password", robots: { index: false, follow: false } };

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={<div className="page-shell" aria-busy="true">Loading password reset…</div>}>
      <AuthForm mode="reset" />
    </Suspense>
  );
}
