import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Create an account", robots: { index: false, follow: false } };

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="page-shell" aria-busy="true">Loading registration…</div>}>
      <AuthForm mode="register" />
    </Suspense>
  );
}
