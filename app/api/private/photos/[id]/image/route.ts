import { cookies } from "next/headers";
import { connection, NextResponse } from "next/server";
import { createCloudinaryDeliveryUrl, isCloudinaryConfigured } from "@/lib/cloudinary";
import { getFirebaseAdmin, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { withApiError } from "@/lib/api-response";

const SESSION_COOKIE = "stillframe_session";

export const GET = withApiError("private/photos/[id]/image:GET", async (
  _request: Request,
  context: { params: Promise<{ id: string }> },
) => {
  await connection();
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE)?.value;
  if (!isFirebaseAdminConfigured() || !isCloudinaryConfigured()) {
    return NextResponse.json({ error: "Private photograph delivery is not configured." }, {
      status: 503,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  if (!sessionCookie) {
    return NextResponse.json({ error: "Photograph not found." }, {
      status: 404,
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  const { auth, db } = getFirebaseAdmin();
  let uid: string;
  let isAdmin: boolean;
  try {
    const identity = await auth.verifySessionCookie(sessionCookie, true);
    uid = identity.uid;
    isAdmin = identity.admin === true;
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      typeof error.code === "string" &&
      [
        "auth/argument-error",
        "auth/session-cookie-expired",
        "auth/session-cookie-revoked",
        "auth/invalid-session-cookie",
        "auth/user-disabled",
        "auth/user-not-found",
      ].includes(error.code)
    ) {
      return NextResponse.json({ error: "Photograph not found." }, {
        status: 404,
        headers: { "Cache-Control": "private, no-store" },
      });
    }
    throw error;
  }

  const { id } = await context.params;
  const photo = await db.collection("photos").doc(id).get();
  const ownerId = photo.get("userId");
  const isOwner = ownerId === uid;
  if (
    !photo.exists ||
    (!isOwner && !isAdmin) ||
    (photo.get("visibility") !== "private" && !isAdmin)
  ) {
    return NextResponse.json({ error: "Photograph not found." }, {
      status: 404,
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  const publicId = photo.get("publicId");
  if (
    typeof publicId !== "string" ||
    typeof ownerId !== "string" ||
    !publicId.startsWith(`photographs/${ownerId}/`)
  ) {
    return NextResponse.json({ error: "Photograph not found." }, {
      status: 404,
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  const cloudinaryUrl = createCloudinaryDeliveryUrl(publicId, 1800);
  const upstream = await fetch(cloudinaryUrl, {
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!upstream.ok || !upstream.body || !upstream.headers.get("content-type")?.startsWith("image/")) {
    console.error("[api:private/photos/[id]/image:GET] Cloudinary delivery failed", {
      status: upstream.status,
      contentType: upstream.headers.get("content-type"),
    });
    return NextResponse.json({ error: "The private photograph could not be delivered." }, {
      status: 502,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "Content-Type": upstream.headers.get("content-type") ?? "application/octet-stream",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  });
  const contentLength = upstream.headers.get("content-length");
  if (contentLength) headers.set("Content-Length", contentLength);
  return new Response(upstream.body, {
    status: 200,
    headers,
  });
});
