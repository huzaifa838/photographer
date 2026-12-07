import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createCloudinaryUploadSignature, isCloudinaryConfigured } from "@/lib/cloudinary";
import { getFirebaseAdmin, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { verifyBearerToken } from "@/lib/firebase/server-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { withApiError } from "@/lib/api-response";
import {
  getMissingPhotoProfileFields,
  getPhotoProfileCompletionError,
} from "@/lib/photo-profile";

const requestSchema = z.object({
  publicId: z.string().regex(/^[a-zA-Z0-9_-]{20,64}$/).optional(),
  purpose: z.enum(["photo", "avatar"]).default("photo"),
});

export const POST = withApiError("cloudinary/signature:POST", async (request: Request) => {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Firebase Admin is not configured." }, { status: 503 });
  }
  if (!isCloudinaryConfigured()) {
    return NextResponse.json({ error: "Cloudinary is not configured." }, { status: 503 });
  }
  const identity = await verifyBearerToken(request);
  if (!identity) {
    return NextResponse.json({ error: "Sign in to upload photographs." }, { status: 401 });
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
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid upload request." }, { status: 400 });
  }

  if (parsed.data.purpose === "photo") {
    const { db } = getFirebaseAdmin();
    const profile = await db.collection("users").doc(identity.uid).get();
    const missingFields = getMissingPhotoProfileFields(profile.data());
    if (missingFields.length) {
      return NextResponse.json(getPhotoProfileCompletionError(missingFields), { status: 409 });
    }
  }

  const publicId = parsed.data.publicId ?? randomUUID().replaceAll("-", "");
  const signature = createCloudinaryUploadSignature(identity.uid, publicId, parsed.data.purpose);
  return NextResponse.json(signature, {
    headers: { "Cache-Control": "private, no-store" },
  });
});
