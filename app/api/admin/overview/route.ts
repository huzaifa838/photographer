import { connection, NextResponse } from "next/server";
import { getFirebaseAdmin, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { verifyBearerToken } from "@/lib/firebase/server-auth";
import { hasAdminClaim } from "@/lib/security/admin";
import { withApiError } from "@/lib/api-response";

export const GET = withApiError("admin/overview:GET", async (request: Request) => {
  await connection();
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

  const { db } = getFirebaseAdmin();
  const [users, total, pending, published, rejected] = await Promise.all([
    db.collection("users").count().get(),
    db.collection("photos").count().get(),
    db.collection("photos").where("status", "==", "pending").count().get(),
    db.collection("photos").where("status", "==", "published").count().get(),
    db.collection("photos").where("status", "==", "rejected").count().get(),
  ]);
  return NextResponse.json({
    registeredUsers: users.data().count,
    totalPhotos: total.data().count,
    pendingPhotos: pending.data().count,
    publishedPhotos: published.data().count,
    rejectedPhotos: rejected.data().count,
  }, { headers: { "Cache-Control": "private, no-store" } });
});
