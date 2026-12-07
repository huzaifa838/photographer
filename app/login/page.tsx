import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: false } };

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="page-shell" aria-busy="true">Loading sign in…</div>}>
      <AuthForm mode="login" />
    </Suspense>
  );
}
