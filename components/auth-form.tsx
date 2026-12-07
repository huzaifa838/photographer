"use client";

import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  GoogleAuthProvider,
  signInWithPopup,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
  type User,
} from "firebase/auth";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { loginSchema, registrationSchema } from "@/lib/validation";
import {
  getFirebaseAuth,
  getMissingFirebaseClientVariables,
} from "@/lib/firebase/client";
import { useAuth } from "@/components/auth-provider";
import { z } from "zod";
import { readApiJson } from "@/lib/api-client";

type Mode = "register" | "login" | "reset";
type Registration = z.infer<typeof registrationSchema>;
type Login = z.infer<typeof loginSchema>;
type Reset = { email: string };

function getSafeReturnPath(value: string | null) {
  if (!value?.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return "/dashboard";
  }
  return value;
}

async function ensureProfile(user: User) {
  const token = await user.getIdToken();
  const response = await fetch("/api/profile", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  try {
    await readApiJson(response);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (response.status === 503 && message === "Firebase Admin is not configured.") {
      throw new Error(
        "Google sign-in succeeded, but server-side Firebase Admin credentials are missing. Add FIREBASE_ADMIN_PROJECT_ID, FIREBASE_ADMIN_CLIENT_EMAIL, and FIREBASE_ADMIN_PRIVATE_KEY to .env.local, then restart the app.",
      );
    }
    throw error;
  }
}

function messageFor(error: unknown) {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String(error.code)
      : "";
  if (code.includes("email-already-in-use")) return "An account already uses this email. Try signing in instead.";
  if (code.includes("invalid-credential") || code.includes("wrong-password")) return "The email or password isn’t correct.";
  if (code.includes("weak-password")) return "Choose a stronger password.";
  if (code.includes("too-many-requests")) return "Too many attempts. Wait a little and try again.";
  if (code.includes("user-not-found")) return "No account was found for that email.";
  if (code.includes("popup-blocked")) return "Your browser blocked the Google sign-in window. Allow popups and try again.";
  if (code.includes("popup-closed-by-user")) return "Google sign-in was cancelled.";
  if (code.includes("unauthorized-domain")) return "This site is not authorized in Firebase Authentication. Use http://localhost:3000 or add 127.0.0.1 under Firebase Console → Authentication → Settings → Authorized domains.";
  if (code.includes("operation-not-allowed")) return "Google sign-in is not enabled for this Firebase project. Enable the Google provider under Firebase Console → Authentication → Sign-in method.";
  if (code.includes("network-request-failed")) return "Firebase could not reach its sign-in service. Check your connection and Firebase project configuration.";
  if (code.includes("account-exists-with-different-credential")) return "An account already uses this email. Sign in with its existing method.";
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

function firebaseConfigurationMessage() {
  const missing = getMissingFirebaseClientVariables();
  if (missing.length === 0) {
    return "Firebase client settings are unavailable to this app. Make sure .env.local is in the project root and restart the app.";
  }
  return `Firebase client settings are missing: ${missing.join(", ")}. Add them to .env.local in the project root, save the file, then restart the app.`;
}

function AuthScaffold({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: React.ReactNode;
}) {
  return (
    <section className="page-shell">
      <div className="auth-shell">
        <aside className="auth-art">
          <div className="auth-art-content">
            <span className="eyebrow">A community for photography</span>
            <h2>Every frame has a story.</h2>
            <p>Find the photographs that stay with you — and share the ones you can’t keep to yourself.</p>
          </div>
        </aside>
        <div className="auth-form-panel">
          <div className="form-wrap">
            <span className="eyebrow">Stillframe account</span>
            <h1>{title}</h1>
            <p className="form-intro">{intro}</p>
            {children}
          </div>
        </div>
      </div>
    </section>
  );
}

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { configured } = useAuth();
  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");
  const [googleBusy, setGoogleBusy] = useState(false);
  const returnTo = getSafeReturnPath(searchParams.get("next"));
  const uploadRequired = returnTo.split(/[?#]/, 1)[0] === "/upload";

  const returnQuery = `?next=${encodeURIComponent(returnTo)}`;
  const title =
    mode === "register" ? "Create your account" : mode === "login" ? "Welcome back" : "Reset your password";
  const intro =
    uploadRequired
      ? "An account is required to upload photographs. Sign in or create your free photographer profile to continue."
      : mode === "register"
      ? "Join independent photographers sharing the way they see the world."
      : mode === "login"
        ? "Sign in to manage your work and keep discovering."
        : "We’ll send a reset link to the email address on your account.";

  const registerForm = useForm<Registration>({
    resolver: zodResolver(registrationSchema),
    defaultValues: { displayName: "", username: "", email: "", password: "" },
  });
  const loginForm = useForm<Login>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });
  const resetForm = useForm<Reset>({ defaultValues: { email: "" } });

  async function submitRegistration(values: Registration) {
    setFormError("");
    setFormSuccess("");
    if (!configured) {
      setFormError(firebaseConfigurationMessage());
      return;
    }
    try {
      const auth = getFirebaseAuth();
      const credential = await createUserWithEmailAndPassword(auth, values.email, values.password);
      await updateProfile(credential.user, { displayName: values.displayName });
      const token = await credential.user.getIdToken();
      const response = await fetch("/api/profile", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          username: values.username,
          displayName: values.displayName,
        }),
      });
      try {
        await readApiJson(response);
      } catch (profileError) {
        const detail = profileError instanceof Error ? profileError.message : "Please try again from settings.";
        setFormError(`Your account was created, but your profile could not be completed: ${detail}`);
        return;
      }
      await sendEmailVerification(credential.user);
      router.push(returnTo);
      router.refresh();
    } catch (error) {
      setFormError(messageFor(error));
    }
  }

  async function submitLogin(values: Login) {
    setFormError("");
    if (!configured) {
      setFormError(firebaseConfigurationMessage());
      return;
    }
    try {
      const credential = await signInWithEmailAndPassword(getFirebaseAuth(), values.email, values.password);
      await ensureProfile(credential.user);
      router.push(returnTo);
      router.refresh();
    } catch (error) {
      setFormError(messageFor(error));
    }
  }

  async function submitGoogleSignIn() {
    setFormError("");
    setFormSuccess("");
    if (!configured) {
      setFormError(firebaseConfigurationMessage());
      return;
    }

    setGoogleBusy(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      const credential = await signInWithPopup(getFirebaseAuth(), provider);
      await ensureProfile(credential.user);
      router.push(returnTo);
      router.refresh();
    } catch (error) {
      setFormError(messageFor(error));
    } finally {
      setGoogleBusy(false);
    }
  }

  async function submitReset(values: Reset) {
    setFormError("");
    setFormSuccess("");
    if (!configured) {
      setFormError(firebaseConfigurationMessage());
      return;
    }
    try {
      await sendPasswordResetEmail(getFirebaseAuth(), values.email);
      setFormSuccess("If an account exists for that address, a password reset email has been sent.");
    } catch (error) {
      setFormError(messageFor(error));
    }
  }

  return (
    <AuthScaffold title={title} intro={intro}>
      {formError && <p className="form-error" role="alert">{formError}</p>}
      {formSuccess && <p className="form-success" role="status">{formSuccess}</p>}
      {mode !== "reset" && (
        <>
          <button
            className="button button-outline form-submit google-auth-button"
            disabled={googleBusy || registerForm.formState.isSubmitting || loginForm.formState.isSubmitting}
            onClick={submitGoogleSignIn}
            type="button"
          >
            <span aria-hidden="true" className="google-mark">G</span>
            {googleBusy ? "Connecting to Google…" : "Continue with Google"}
          </button>
          <div className="auth-divider"><span>or continue with email</span></div>
        </>
      )}
      {mode === "register" && (
        <form onSubmit={registerForm.handleSubmit(submitRegistration)}>
          <div className="field">
            <label htmlFor="displayName">Display name</label>
            <input id="displayName" autoComplete="name" {...registerForm.register("displayName")} />
            {registerForm.formState.errors.displayName && <span className="field-error">{registerForm.formState.errors.displayName.message}</span>}
          </div>
          <div className="field">
            <label htmlFor="username">Username</label>
            <input id="username" autoComplete="username" {...registerForm.register("username")} />
            <span className="field-hint">3–24 letters, numbers, or underscores. Your profile URL uses this name.</span>
            {registerForm.formState.errors.username && <span className="field-error">{registerForm.formState.errors.username.message}</span>}
          </div>
          <div className="field">
            <label htmlFor="registerEmail">Email</label>
            <input id="registerEmail" autoComplete="email" type="email" {...registerForm.register("email")} />
            {registerForm.formState.errors.email && <span className="field-error">{registerForm.formState.errors.email.message}</span>}
          </div>
          <div className="field">
            <label htmlFor="registerPassword">Password</label>
            <input id="registerPassword" autoComplete="new-password" type="password" {...registerForm.register("password")} />
            <span className="field-hint">Use at least 8 characters.</span>
            {registerForm.formState.errors.password && <span className="field-error">{registerForm.formState.errors.password.message}</span>}
          </div>
          <button className="button form-submit" disabled={registerForm.formState.isSubmitting || googleBusy} type="submit">
            {registerForm.formState.isSubmitting ? "Creating account…" : "Create account"}
          </button>
          <p className="form-switch">Already a member? <Link href={`/login${returnQuery}`}>Sign in</Link></p>
        </form>
      )}
      {mode === "login" && (
        <form onSubmit={loginForm.handleSubmit(submitLogin)}>
          <div className="field">
            <label htmlFor="loginEmail">Email</label>
            <input id="loginEmail" autoComplete="email" type="email" {...loginForm.register("email")} />
            {loginForm.formState.errors.email && <span className="field-error">{loginForm.formState.errors.email.message}</span>}
          </div>
          <div className="field">
            <label htmlFor="loginPassword">Password</label>
            <input id="loginPassword" autoComplete="current-password" type="password" {...loginForm.register("password")} />
            {loginForm.formState.errors.password && <span className="field-error">{loginForm.formState.errors.password.message}</span>}
          </div>
          <Link className="inline-form-link" href={`/forgot-password${returnQuery}`}>Forgot password?</Link>
          <button className="button form-submit" disabled={loginForm.formState.isSubmitting || googleBusy} type="submit">
            {loginForm.formState.isSubmitting ? "Signing in…" : "Sign in"}
          </button>
          <p className="form-switch">New to Stillframe? <Link href={`/register${returnQuery}`}>Create an account</Link></p>
        </form>
      )}
      {mode === "reset" && (
        <form onSubmit={resetForm.handleSubmit(submitReset)}>
          <div className="field">
            <label htmlFor="resetEmail">Email</label>
            <input id="resetEmail" autoComplete="email" type="email" {...resetForm.register("email", { required: "Enter your email address." })} />
            {resetForm.formState.errors.email && <span className="field-error">{resetForm.formState.errors.email.message}</span>}
          </div>
          <button className="button form-submit" disabled={resetForm.formState.isSubmitting} type="submit">
            {resetForm.formState.isSubmitting ? "Sending…" : "Send reset link"}
          </button>
          <p className="form-switch"><Link href={`/login${returnQuery}`}>Back to sign in</Link></p>
        </form>
      )}
    </AuthScaffold>
  );
}
