
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getFirebaseAdmin,
  isFirebaseAdminConfigured,
} from "@/lib/firebase/admin";
import { withApiError } from "@/lib/api-response";

const SESSION_COOKIE = "stillframe_session";
const SESSION_DURATION_MS = 5 * 24 * 60 * 60 * 1000;

const bodySchema = z.object({
  idToken: z.string().min(1).max(8192),
});

function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");

  if (!origin) {
    return false;
  }

  try {
    const receivedOrigin = new URL(origin);

    // Reject non-canonical or malformed origins.
    if (origin !== receivedOrigin.origin) {
      return false;
    }

    const requestUrl = new URL(request.url);
    const allowedOrigins = new Set([requestUrl.origin]);
    const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    const host = forwardedHost ?? request.headers.get("host");
    const forwardedProtocol = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
    const protocol = forwardedProtocol
      ? `${forwardedProtocol.replace(/:$/, "")}:`
      : requestUrl.protocol;

    if (host) {
      try {
        allowedOrigins.add(new URL(`${protocol}//${host}`).origin);
      } catch {
        return false;
      }
    }

    return allowedOrigins.has(receivedOrigin.origin);
  } catch {
    return false;
  }
}

export const POST = withApiError("auth/session:POST", async (request: Request) => {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { error: "Request origin is not allowed." },
      { status: 403 }
    );
  }

  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Firebase Admin is not configured." },
      { status: 503 }
    );
  }

  let input: unknown;

  try {
    input = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const parsed = bodySchema.safeParse(input);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "A valid Firebase ID token is required." },
      { status: 400 }
    );
  }

  const { auth } = getFirebaseAdmin();

  let sessionCookie: string;

  try {
    await auth.verifyIdToken(parsed.data.idToken, true);

    sessionCookie = await auth.createSessionCookie(
      parsed.data.idToken,
      {
        expiresIn: SESSION_DURATION_MS,
      }
    );
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      typeof error.code === "string" &&
      [
        "auth/argument-error",
        "auth/id-token-expired",
        "auth/id-token-revoked",
        "auth/invalid-id-token",
        "auth/user-disabled",
        "auth/user-not-found",
      ].includes(error.code)
    ) {
      return NextResponse.json(
        { error: "The Firebase sign-in token is invalid or expired." },
        { status: 401 }
      );
    }
    throw error;
  }

  const response = NextResponse.json({ ok: true });

  response.cookies.set(SESSION_COOKIE, sessionCookie, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DURATION_MS / 1000,
  });

  response.headers.set("Cache-Control", "private, no-store");

  return response;
});

export const DELETE = withApiError("auth/session:DELETE", async (request: Request) => {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { error: "Request origin is not allowed." },
      { status: 403 }
    );
  }

  const response = NextResponse.json({ ok: true });

  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });

  response.headers.set("Cache-Control", "private, no-store");

  return response;
});
