import { createHash } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createCloudinaryDeliveryUrl,
  getAuthenticatedCloudinaryAsset,
  isCloudinaryConfigured,
} from "@/lib/cloudinary";
import { getFirebaseAdmin, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { verifyBearerToken } from "@/lib/firebase/server-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { photoMetadataSchema, photoSlugSchema } from "@/lib/validation";
import { createSearchTokens } from "@/lib/photography";
import { withApiError } from "@/lib/api-response";
import {
  getMissingPhotoProfileFields,
  getPhotoProfileCompletionError,
  type PhotoProfileField,
} from "@/lib/photo-profile";

const createSchema = photoMetadataSchema.extend({
  publicId: z.string().regex(/^photographs\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]{20,64}$/),
  slug: photoSlugSchema,
});

export const POST = withApiError("photos:POST", async (request: Request) => {
  if (!isFirebaseAdminConfigured() || !isCloudinaryConfigured()) {
    return NextResponse.json({ error: "Firebase Admin or Cloudinary is not configured." }, { status: 503 });
  }
  const identity = await verifyBearerToken(request);
  if (!identity) {
    return NextResponse.json({ error: "Sign in to publish photographs." }, { status: 401 });
  }
  if (!identity.email_verified) {
    return NextResponse.json({ error: "Verify your email address before uploading." }, { status: 403 });
  }
  const rate = await checkRateLimit(identity.uid, "upload");
  if (!rate.configured) {
    return NextResponse.json({ error: "Uploads are unavailable because rate limiting is not configured." }, { status: 503 });
  }
  if (!rate.success) {
    return NextResponse.json({ error: "Upload limit reached. Try again later." }, { status: 429 });
  }
  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) {
    return NextResponse.json({ error: z.flattenError(parsed.error).fieldErrors }, { status: 400 });
  }
  if (!parsed.data.publicId.startsWith(`photographs/${identity.uid}/`)) {
    return NextResponse.json({ error: "This Cloudinary asset does not belong to your account." }, { status: 403 });
  }

  let asset;
  try {
    asset = await getAuthenticatedCloudinaryAsset(parsed.data.publicId);
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "http_code" in error &&
      error.http_code === 404
    ) {
      return NextResponse.json({ error: "The uploaded Cloudinary asset was not found." }, { status: 400 });
    }
    console.error("[photos:POST:cloudinary-verify]", {
      name: error instanceof Error ? error.name : "UnknownError",
      httpCode:
        typeof error === "object" && error !== null && "http_code" in error
          ? error.http_code
          : undefined,
    });
    return NextResponse.json(
      { error: "Cloudinary could not verify the uploaded image. Please try again." },
      { status: 502 },
    );
  }
  if (
    asset.public_id !== parsed.data.publicId ||
    asset.type !== "authenticated" ||
    asset.resource_type !== "image" ||
    !["jpg", "jpeg", "png", "webp"].includes(asset.format) ||
    asset.bytes > 20 * 1024 * 1024 ||
    asset.width < 320 ||
    asset.width > 10000 ||
    asset.height < 240 ||
    asset.height > 10000
  ) {
    return NextResponse.json({ error: "The uploaded image does not meet the supported format, size, or dimension requirements." }, { status: 400 });
  }

  const { db } = getFirebaseAdmin();
  const { slug, publicId, ...details } = parsed.data;
  const profileRef = db.collection("users").doc(identity.uid);
  const photoRef = db.collection("photos").doc(slug);
  const assetClaimId = createHash("sha256").update(parsed.data.publicId).digest("hex");
  const assetClaimRef = db.collection("photoAssets").doc(assetClaimId);
  let alreadySaved = false;
  try {
    await db.runTransaction(async (transaction) => {
      alreadySaved = false;
      const [profile, photo, claim] = await Promise.all([
        transaction.get(profileRef),
        transaction.get(photoRef),
        transaction.get(assetClaimRef),
      ]);
      const missingProfileFields = getMissingPhotoProfileFields(profile.data());
      if (missingProfileFields.length) {
        throw new IncompleteProfileError(missingProfileFields);
      }
      const existingStatus = photo.get("status");
      const existingVisibility = photo.get("visibility");
      const existingStateIsConsistent =
        (existingStatus === "pending" && existingVisibility === "private") ||
        (existingStatus === "published" && existingVisibility === "public") ||
        (existingStatus === "rejected" && existingVisibility === "private");
      const matchingExistingPhoto =
        photo.exists &&
        photo.get("userId") === identity.uid &&
        photo.get("publicId") === publicId &&
        existingStateIsConsistent &&
        claim.exists &&
        claim.get("userId") === identity.uid &&
        claim.get("photoId") === slug;
      if (matchingExistingPhoto) {
        alreadySaved = true;
        return;
      }
      if (photo.exists) throw new PhotoSlugTakenError();
      if (claim.exists) throw new AssetAlreadyUsedError();

      const profileData = profile.data()!;
      transaction.create(photoRef, {
        ...details,
        publicId,
        status: "published",
        visibility: "public",
        searchTokens: createSearchTokens([
          parsed.data.title,
          profileData.displayName,
          profileData.username,
          parsed.data.category,
          ...parsed.data.tags,
          parsed.data.location,
          parsed.data.description,
        ]),
        userId: identity.uid,
        username: profileData.username,
        displayName: profileData.displayName,
        profilePhotoPublicId: profileData.profilePhotoPublicId ?? "",
        profilePhotoUrl: profileData.profilePhotoUrl ?? "",
        width: asset.width,
        height: asset.height,
        format: asset.format,
        bytes: asset.bytes,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      transaction.create(assetClaimRef, {
        userId: identity.uid,
        photoId: parsed.data.slug,
        createdAt: FieldValue.serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof IncompleteProfileError) {
      return NextResponse.json(getPhotoProfileCompletionError(error.missingFields), { status: 409 });
    }
    if (error instanceof PhotoSlugTakenError) {
      return NextResponse.json({ error: "That photograph URL is already in use. Please try uploading again." }, { status: 409 });
    }
    if (error instanceof AssetAlreadyUsedError) {
      return NextResponse.json({ error: "This image has already been attached to a photograph." }, { status: 409 });
    }
    throw error;
  }

  const savedDocument = await photoRef.get();
  if (!savedDocument.exists || savedDocument.get("userId") !== identity.uid) {
    throw new Error("The photograph was saved but could not be confirmed.");
  }
  const savedData = savedDocument.data()!;
  return NextResponse.json(
    {
      ok: true,
      photo: {
        id: slug,
        title: savedData.title,
        description: savedData.description,
        altText: savedData.altText,
        category: savedData.category,
        tags: savedData.tags,
        location: savedData.location,
        status: savedData.status,
        visibility: savedData.visibility,
        rejectionReason: savedData.rejectionReason,
        userId: identity.uid,
        username: savedData.username,
        displayName: savedData.displayName,
        publicId: savedData.publicId,
        width: savedData.width,
        height: savedData.height,
        format: savedData.format,
        bytes: savedData.bytes,
        createdAt: savedDocument.get("createdAt")?.toDate?.().toISOString?.() ?? "",
        updatedAt: savedDocument.get("updatedAt")?.toDate?.().toISOString?.() ?? "",
        imageUrl: savedData.visibility === "private"
          ? `/api/private/photos/${encodeURIComponent(slug)}/image`
          : createCloudinaryDeliveryUrl(savedData.publicId, 1200),
      },
    },
    { status: alreadySaved ? 200 : 201 },
  );
});

class IncompleteProfileError extends Error {
  constructor(readonly missingFields: PhotoProfileField[]) {
    super("A complete photographer profile is required.");
  }
}
class PhotoSlugTakenError extends Error {}
class AssetAlreadyUsedError extends Error {}
