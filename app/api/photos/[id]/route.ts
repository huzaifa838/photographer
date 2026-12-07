import { createHash } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { z } from "zod";
import { deleteCloudinaryAsset, isCloudinaryConfigured } from "@/lib/cloudinary";
import { verifyPhotoOwner } from "@/lib/data";
import { verifyBearerToken } from "@/lib/firebase/server-auth";
import { getFirebaseAdmin, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { checkRateLimit } from "@/lib/rate-limit";
import { photoMetadataSchema } from "@/lib/validation";
import { createSearchTokens } from "@/lib/photography";
import { withApiError } from "@/lib/api-response";

const updatePhoto = withApiError("photos/[id]:PATCH", async (
  request: Request,
  context: { params: Promise<{ id: string }> },
) => {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Firebase Admin is not configured." }, { status: 503 });
  }
  const identity = await verifyBearerToken(request);
  if (!identity) {
    return NextResponse.json({ error: "Sign in to edit photographs." }, { status: 401 });
  }
  if (!identity.email_verified) {
    return NextResponse.json({ error: "Verify your email address before editing photographs." }, { status: 403 });
  }
  const rate = await checkRateLimit(identity.uid, "upload");
  if (!rate.configured) {
    return NextResponse.json({ error: "Photo editing is unavailable because rate limiting is not configured." }, { status: 503 });
  }
  if (!rate.success) {
    return NextResponse.json({ error: "Too many photo changes. Try again later." }, { status: 429 });
  }
  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const parsed = photoMetadataSchema.safeParse(input);
  if (!parsed.success) {
    return NextResponse.json({ error: z.flattenError(parsed.error).fieldErrors }, { status: 400 });
  }
  const { id } = await context.params;
  const photo = await verifyPhotoOwner(id, identity.uid);
  if (!photo) {
    return NextResponse.json({ error: "Photograph not found." }, { status: 404 });
  }
  if (photo.data.deletionPending === true) {
    return NextResponse.json({ error: "This photograph is being deleted and can no longer be edited." }, { status: 409 });
  }

  await photo.reference.update({
    ...parsed.data,
    tags: parsed.data.tags.slice(0, 12),
    searchTokens: createSearchTokens([
      parsed.data.title,
      typeof photo.data.displayName === "string" ? photo.data.displayName : "",
      typeof photo.data.username === "string" ? photo.data.username : "",
      parsed.data.category,
      ...parsed.data.tags,
      parsed.data.location,
      parsed.data.description,
    ]),
    updatedAt: FieldValue.serverTimestamp(),
  });
  return NextResponse.json({ ok: true });
});

export const PATCH = updatePhoto;
export const PUT = updatePhoto;

export const DELETE = withApiError("photos/[id]:DELETE", async (
  request: Request,
  context: { params: Promise<{ id: string }> },
) => {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Firebase Admin is not configured." }, { status: 503 });
  }
  const identity = await verifyBearerToken(request);
  if (!identity) {
    return NextResponse.json({ error: "Sign in to delete photographs." }, { status: 401 });
  }
  const rate = await checkRateLimit(identity.uid, "upload");
  if (!rate.configured) {
    return NextResponse.json({ error: "Photo deletion is unavailable because rate limiting is not configured." }, { status: 503 });
  }
  if (!rate.success) {
    return NextResponse.json({ error: "Too many photo changes. Try again later." }, { status: 429 });
  }

  const { id } = await context.params;
  const photo = await verifyPhotoOwner(id, identity.uid);
  if (!photo) {
    return NextResponse.json({ error: "Photograph not found." }, { status: 404 });
  }
  const publicId = photo.data.publicId;
  if (typeof publicId !== "string" || !publicId.startsWith(`photographs/${identity.uid}/`)) {
    return NextResponse.json({ error: "Photograph ownership data is invalid." }, { status: 409 });
  }
  if (!isCloudinaryConfigured()) {
    return NextResponse.json({ error: "Cloudinary is not configured." }, { status: 503 });
  }

  const { db } = getFirebaseAdmin();
  const assetClaimId = createHash("sha256").update(publicId).digest("hex");
  const assetClaimRef = db.collection("photoAssets").doc(assetClaimId);
  const claim = await assetClaimRef.get();
  if (
    claim.exists &&
    (claim.get("userId") !== identity.uid || claim.get("photoId") !== id)
  ) {
    return NextResponse.json({ error: "Photograph asset ownership data is invalid." }, { status: 409 });
  }

  await photo.reference.update({
    visibility: "private",
    deletionPending: true,
    updatedAt: FieldValue.serverTimestamp(),
  });
  await deleteCloudinaryAsset(publicId);
  try {
    await db.runTransaction(async (transaction) => {
      const [currentPhoto, currentClaim] = await Promise.all([
        transaction.get(photo.reference),
        transaction.get(assetClaimRef),
      ]);
      if (
        !currentPhoto.exists ||
        currentPhoto.get("userId") !== identity.uid ||
        currentPhoto.get("publicId") !== publicId ||
        currentPhoto.get("deletionPending") !== true
      ) {
        throw new PhotoDeletionConflictError();
      }
      if (
        currentClaim.exists &&
        (currentClaim.get("userId") !== identity.uid || currentClaim.get("photoId") !== id)
      ) {
        throw new PhotoDeletionConflictError();
      }
      transaction.delete(photo.reference);
      if (currentClaim.exists) transaction.delete(assetClaimRef);
    });
  } catch (error) {
    if (error instanceof PhotoDeletionConflictError) {
      return NextResponse.json({ error: "The photograph changed while deletion was in progress. Try again." }, { status: 409 });
    }
    throw error;
  }
  return NextResponse.json({ ok: true });
});

class PhotoDeletionConflictError extends Error {
  constructor() {
    super("The photograph changed while deletion was in progress.");
  }
}
