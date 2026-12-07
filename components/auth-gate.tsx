"use client";

import Link from "next/link";
import { sendEmailVerification } from "firebase/auth";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { ConfigNotice } from "@/components/config-notice";
import { useAuth } from "@/components/auth-provider";

export function AuthGate({
  children,
  redirectTo,
}: {
  children: ReactNode;
  redirectTo?: string;
}) {
  const router = useRouter();
  const { user, loading, configured, sessionError } = useAuth();
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (redirectTo && !loading && configured && !user) {
      router.replace(`/login?next=${encodeURIComponent(redirectTo)}`);
    }
  }, [configured, loading, redirectTo, router, user]);

  if (loading) {
    return <div className="page-shell"><div aria-label="Loading account" className="skeleton-card" /></div>;
  }
  if (!configured) {
    return <div className="page-shell"><ConfigNotice /></div>;
  }
  if (!user) {
    return (
      <section className="page-shell">
        <div className="empty-gallery">
          <h1>{redirectTo ? "An account is required to upload." : "Sign in to continue"}</h1>
          <p>
            {redirectTo
              ? "Create an account or sign in to upload and manage your own photographs."
              : "Your studio is private to your account. Sign in to manage your photographs and profile."}
          </p>
          <div className="auth-gate-actions">
            <Link className="button" href={`/login${redirectTo ? `?next=${encodeURIComponent(redirectTo)}` : ""}`}>
              Sign in
            </Link>
            <Link className="button button-outline" href={`/register${redirectTo ? `?next=${encodeURIComponent(redirectTo)}` : ""}`}>
              Create an account
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <>
      {sessionError && (
        <div className="session-error" role="alert">
          Your sign-in is active, but private image delivery could not be secured: {sessionError}
        </div>
      )}
      {!user.emailVerified && (
        <div className="verification-banner">
          <span>Verify your email address to upload photographs.</span>
          <button onClick={async () => {
            setMessage("");
            try {
              if (!user) return;
              await sendEmailVerification(user);
              setMessage("A new verification email has been sent.");
            } catch (error) {
              setMessage(error instanceof Error ? error.message : "Could not send verification email.");
            }
          }} type="button">Resend verification</button>
          {message && <small role="status">{message}</small>}
        </div>
      )}
      {children}
    </>
  );
}
