import { randomUUID } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { reportSchema } from "@/lib/validation";
import { getFirebaseAdmin, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyBearerToken } from "@/lib/firebase/server-auth";
import { withApiError } from "@/lib/api-response";

export const POST = withApiError("reports:POST", async (request: Request) => {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Firebase Admin is not configured." }, { status: 503 });
  }
  const identity = await verifyBearerToken(request);
  if (!identity) {
    return NextResponse.json({ error: "Sign in to send a report." }, { status: 401 });
  }
  const rate = await checkRateLimit(identity.uid, "profile");
  if (!rate.configured) {
    return NextResponse.json({ error: "Reporting is unavailable because rate limiting is not configured." }, { status: 503 });
  }
  if (!rate.success) {
    return NextResponse.json({ error: "Too many reports. Try again later." }, { status: 429 });
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) {
    return NextResponse.json({ error: "Please check the report details." }, { status: 400 });
  }

  const { db } = getFirebaseAdmin();
  const photoRef = db.collection("photos").doc(parsed.data.photoId);
  const photo = await photoRef.get();
  if (
    !photo.exists ||
    photo.get("status") !== "published" ||
    photo.get("visibility") !== "public"
  ) {
    return NextResponse.json({ error: "Photograph not found." }, { status: 404 });
  }
  const reportId = randomUUID();
  await db.collection("reports").doc(reportId).create({
    reportId,
    photoId: parsed.data.photoId,
    reporterId: identity.uid,
    reason: parsed.data.reason,
    details: parsed.data.details,
    status: "new",
    createdAt: FieldValue.serverTimestamp(),
  });
  return NextResponse.json({ ok: true });
});
