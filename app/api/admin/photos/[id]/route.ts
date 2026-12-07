import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getFirebaseAdmin, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { verifyBearerToken } from "@/lib/firebase/server-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { hasAdminClaim } from "@/lib/security/admin";
import { moderationDecisionSchema } from "@/lib/validation";
import { withApiError } from "@/lib/api-response";

const photoIdSchema = z.string().regex(/^[a-z0-9-]{1,100}$/);

export const PATCH = withApiError("admin/photos/[id]:PATCH", async (
  request: Request,
  context: { params: Promise<{ id: string }> },
) => {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Firebase Admin is not configured." }, { status: 503 });
  }
  const identity = await verifyBearerToken(request);
  if (!identity) {
    return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  }
  if (!hasAdminClaim(identity)) {
    return NextResponse.json({ error: "Administrator access is required." }, { status: 403 });
  }
  const rate = await checkRateLimit(identity.uid, "upload");
  if (!rate.configured) {
    return NextResponse.json({ error: "Moderation is unavailable because rate limiting is not configured." }, { status: 503 });
  }
  if (!rate.success) {
    return NextResponse.json({ error: "Too many moderation actions. Try again later." }, { status: 429 });
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const decision = moderationDecisionSchema.safeParse(input);
  if (!decision.success) {
    return NextResponse.json({ error: z.flattenError(decision.error).fieldErrors }, { status: 400 });
  }
  const { id } = await context.params;
  if (!photoIdSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid photograph ID." }, { status: 400 });
  }

  const { db } = getFirebaseAdmin();
  const photoRef = db.collection("photos").doc(id);
  const targetStatus = decision.data.action === "approve" ? "published" : "rejected";
  const targetVisibility = decision.data.action === "approve" ? "public" : "private";
  try {
    const changed = await db.runTransaction(async (transaction) => {
      const photo = await transaction.get(photoRef);
      if (!photo.exists) throw new PhotoNotFoundError();
      if (
        photo.get("status") === targetStatus &&
        photo.get("visibility") === targetVisibility
      ) {
        return false;
      }
      if (photo.get("status") !== "pending" || photo.get("visibility") !== "private") {
        throw new PhotoStateConflictError();
      }

      const update: FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData> = {
        status: targetStatus,
        visibility: targetVisibility,
        updatedAt: FieldValue.serverTimestamp(),
      };
      if (decision.data.action === "approve") {
        update.approvedAt = FieldValue.serverTimestamp();
        update.approvedBy = identity.uid;
        update.rejectedAt = FieldValue.delete();
        update.rejectedBy = FieldValue.delete();
        update.rejectionReason = FieldValue.delete();
      } else {
        update.rejectedAt = FieldValue.serverTimestamp();
        update.rejectedBy = identity.uid;
        if (decision.data.reason) update.rejectionReason = decision.data.reason;
        else update.rejectionReason = FieldValue.delete();
        update.approvedAt = FieldValue.delete();
        update.approvedBy = FieldValue.delete();
      }
      transaction.update(photoRef, update);
      return true;
    });
    return NextResponse.json(
      { ok: true, id, status: targetStatus, changed },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof PhotoNotFoundError) {
      return NextResponse.json({ error: "Photograph not found." }, { status: 404 });
    }
    if (error instanceof PhotoStateConflictError) {
      return NextResponse.json({ error: "Only pending photographs can be moderated." }, { status: 409 });
    }
    throw error;
  }
});

class PhotoNotFoundError extends Error {}
class PhotoStateConflictError extends Error {}
