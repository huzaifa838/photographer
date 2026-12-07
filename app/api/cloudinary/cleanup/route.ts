import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { deleteCloudinaryAsset, isCloudinaryConfigured } from "@/lib/cloudinary";
import { getFirebaseAdmin, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { verifyBearerToken } from "@/lib/firebase/server-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { withApiError } from "@/lib/api-response";

export const POST = withApiError("cloudinary/cleanup:POST", async (request: Request) => {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Firebase Admin is not configured." }, { status: 503 });
  }
  if (!isCloudinaryConfigured()) {
    return NextResponse.json({ error: "Cloudinary is not configured." }, { status: 503 });
  }
  const identity = await verifyBearerToken(request);
  if (!identity) {
    return NextResponse.json({ error: "Sign in to manage uploaded photographs." }, { status: 401 });
  }
  const rate = await checkRateLimit(identity.uid, "upload");
  if (!rate.configured) {
    return NextResponse.json({ error: "Asset cleanup is unavailable because rate limiting is not configured." }, { status: 503 });
  }
  if (!rate.success) {
    return NextResponse.json({ error: "Too many upload actions. Try again later." }, { status: 429 });
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const publicId =
    typeof input === "object" && input !== null && "publicId" in input
      ? input.publicId
      : null;
  if (
    typeof publicId !== "string" ||
    (!publicId.startsWith(`photographs/${identity.uid}/`) &&
      !publicId.startsWith(`avatars/${identity.uid}/`)) ||
    publicId.length > 200
  ) {
    return NextResponse.json({ error: "Invalid asset identifier." }, { status: 400 });
  }

  const { db } = getFirebaseAdmin();
  if (publicId.startsWith("photographs/")) {
    const claimId = createHash("sha256").update(publicId).digest("hex");
    const claim = await db.collection("photoAssets").doc(claimId).get();
    if (claim.exists) {
      return NextResponse.json(
        { error: "This asset is already attached to a photograph; cleanup was skipped." },
        { status: 409 },
      );
    }
  } else {
    const [profile, photo] = await Promise.all([
      db.collection("users").where("profilePhotoPublicId", "==", publicId).limit(1).get(),
      db.collection("photos").where("profilePhotoPublicId", "==", publicId).limit(1).get(),
    ]);
    if (!profile.empty || !photo.empty) {
      return NextResponse.json(
        { error: "This asset is already used by a profile or photograph; cleanup was skipped." },
        { status: 409 },
      );
    }
  }

  await deleteCloudinaryAsset(publicId);
  return NextResponse.json({ ok: true });
});
