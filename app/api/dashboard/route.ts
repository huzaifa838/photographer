import { FieldPath, Timestamp } from "firebase-admin/firestore";
import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { createCloudinaryDeliveryUrl, isCloudinaryConfigured } from "@/lib/cloudinary";
import { getFirebaseAdmin, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { verifyBearerToken } from "@/lib/firebase/server-auth";
import { withApiError } from "@/lib/api-response";

const cursorSchema = z.object({
  createdAt: z.string().datetime(),
  id: z.string().min(1).max(100),
});

export const GET = withApiError("dashboard:GET", async (request: Request) => {
  await connection();
  if (!isFirebaseAdminConfigured() || !isCloudinaryConfigured()) {
    return NextResponse.json({ error: "The studio is not configured yet." }, { status: 503 });
  }
  const identity = await verifyBearerToken(request);
  if (!identity) {
    return NextResponse.json({ error: "Sign in to view your studio." }, { status: 401 });
  }
  const url = new URL(request.url);
  const photoId = url.searchParams.get("photoId");
  const { db } = getFirebaseAdmin();
  if (photoId) {
    const snapshot = await db.collection("photos").doc(photoId).get();
    if (!snapshot.exists || snapshot.get("userId") !== identity.uid) {
      return NextResponse.json({ error: "Photograph not found." }, { status: 404 });
    }
    return NextResponse.json({
      photo: {
        id: snapshot.id,
        ...snapshot.data(),
        status: snapshot.get("status") ?? "published",
        imageUrl: snapshot.get("visibility") === "private"
          ? `/api/private/photos/${encodeURIComponent(snapshot.id)}/image`
          : createCloudinaryDeliveryUrl(snapshot.get("publicId"), 1200),
        createdAt: snapshot.get("createdAt")?.toDate?.().toISOString?.() ?? "",
        updatedAt: snapshot.get("updatedAt")?.toDate?.().toISOString?.() ?? "",
      },
    }, { headers: { "Cache-Control": "private, no-store" } });
  }

  const rawCursor = url.searchParams.get("cursor");
  if (rawCursor && rawCursor.length > 500) {
    return NextResponse.json({ error: "Invalid studio cursor." }, { status: 400 });
  }
  let query = db.collection("photos")
    .where("userId", "==", identity.uid)
    .orderBy("createdAt", "desc")
    .orderBy(FieldPath.documentId(), "desc");
  if (rawCursor) {
    let decoded: unknown;
    try {
      decoded = JSON.parse(Buffer.from(rawCursor, "base64url").toString("utf8"));
    } catch {
      return NextResponse.json({ error: "Invalid studio cursor." }, { status: 400 });
    }
    const parsedCursor = cursorSchema.safeParse(decoded);
    if (!parsedCursor.success) {
      return NextResponse.json({ error: "Invalid studio cursor." }, { status: 400 });
    }
    query = query.startAfter(
      Timestamp.fromDate(new Date(parsedCursor.data.createdAt)),
      parsedCursor.data.id,
    );
  }
  const pageSize = 24;
  const ownedPhotos = db.collection("photos").where("userId", "==", identity.uid);
  const [profile, photoSnapshot] = await Promise.all([
    db.collection("users").doc(identity.uid).get(),
    query.limit(pageSize + 1).get(),
  ]);
  const documents = photoSnapshot.docs.slice(0, pageSize);
  const last = documents.at(-1);
  const [total, pending, published, rejected] = await Promise.all([
    ownedPhotos.count().get(),
    ownedPhotos.where("status", "==", "pending").count().get(),
    ownedPhotos.where("status", "==", "published").count().get(),
    ownedPhotos.where("status", "==", "rejected").count().get(),
  ]);
  const profileData = profile.data();
  return NextResponse.json({
    profile: profile.exists && profileData
      ? {
          ...profileData,
          profilePhotoUrl: profileData.profilePhotoPublicId
            ? createCloudinaryDeliveryUrl(profileData.profilePhotoPublicId, 240)
            : "",
          createdAt: profileData.createdAt?.toDate?.().toISOString?.() ?? "",
          updatedAt: profileData.updatedAt?.toDate?.().toISOString?.() ?? "",
        }
      : null,
    photos: documents.map((snapshot) => ({
      id: snapshot.id,
      ...snapshot.data(),
      status: snapshot.get("status") ?? "published",
      imageUrl: snapshot.get("visibility") === "private"
        ? `/api/private/photos/${encodeURIComponent(snapshot.id)}/image`
        : createCloudinaryDeliveryUrl(snapshot.get("publicId"), 900),
      createdAt: snapshot.get("createdAt")?.toDate?.().toISOString?.() ?? "",
      updatedAt: snapshot.get("updatedAt")?.toDate?.().toISOString?.() ?? "",
    })),
    stats: {
      total: total.data().count,
      pending: pending.data().count,
      published: published.data().count,
      rejected: rejected.data().count,
    },
    nextCursor:
      photoSnapshot.size > pageSize && last
        ? Buffer.from(JSON.stringify({
            createdAt: last.get("createdAt").toDate().toISOString(),
            id: last.id,
          })).toString("base64url")
        : null,
  }, { headers: { "Cache-Control": "private, no-store" } });
});
