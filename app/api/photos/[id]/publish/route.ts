import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createCloudinaryDeliveryUrl, isCloudinaryConfigured } from "@/lib/cloudinary";
import { getFirebaseAdmin, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { verifyBearerToken } from "@/lib/firebase/server-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { withApiError } from "@/lib/api-response";

const photoIdSchema = z.string().regex(/^[a-z0-9-]{1,100}$/);

export const POST = withApiError("photos/[id]/publish:POST", async (
  request: Request,
  context: { params: Promise<{ id: string }> },
) => {
  if (!isFirebaseAdminConfigured() || !isCloudinaryConfigured()) {
    return NextResponse.json({ error: "Firebase Admin or Cloudinary is not configured." }, { status: 503 });
  }
  const identity = await verifyBearerToken(request);
  if (!identity) {
    return NextResponse.json({ error: "Sign in to publish photographs." }, { status: 401 });
  }
  if (!identity.email_verified) {
    return NextResponse.json({ error: "Verify your email address before publishing photographs." }, { status: 403 });
  }
  const rate = await checkRateLimit(identity.uid, "upload");
  if (!rate.configured) {
    return NextResponse.json({ error: "Publishing is unavailable because rate limiting is not configured." }, { status: 503 });
  }
  if (!rate.success) {
    return NextResponse.json({ error: "Too many photo changes. Try again later." }, { status: 429 });
  }

  const { id } = await context.params;
  if (!photoIdSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid photograph ID." }, { status: 400 });
  }

  const { db } = getFirebaseAdmin();
  const photoRef = db.collection("photos").doc(id);
  let photo: { publicId: string; changed: boolean };
  try {
    photo = await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(photoRef);
      if (!snapshot.exists || snapshot.get("userId") !== identity.uid) {
        throw new PhotoNotFoundError();
      }
      if (snapshot.get("deletionPending") === true) {
        throw new PhotoStateConflictError();
      }

      const publicId = snapshot.get("publicId");
      if (
        typeof publicId !== "string" ||
        !publicId.startsWith(`photographs/${identity.uid}/`)
      ) {
        throw new PhotoStateConflictError();
      }

      const status = snapshot.get("status");
      const visibility = snapshot.get("visibility");
      if (status === "published" && visibility === "public") {
        return { publicId, changed: false };
      }
      if (status !== "pending" || visibility !== "private") {
        throw new PhotoStateConflictError();
      }

      transaction.update(photoRef, {
        status: "published",
        visibility: "public",
        updatedAt: FieldValue.serverTimestamp(),
      });
      return { publicId, changed: true };
    });
  } catch (error) {
    if (error instanceof PhotoNotFoundError) {
      return NextResponse.json({ error: "Photograph not found." }, { status: 404 });
    }
    if (error instanceof PhotoStateConflictError) {
      return NextResponse.json({ error: "Only your pending private photographs can be published." }, { status: 409 });
    }
    throw error;
  }

  return NextResponse.json({
    ok: true,
    status: "published",
    visibility: "public",
    changed: photo.changed,
    imageUrl: createCloudinaryDeliveryUrl(photo.publicId, 900),
  }, { headers: { "Cache-Control": "no-store" } });
});

class PhotoNotFoundError extends Error {}
class PhotoStateConflictError extends Error {}
