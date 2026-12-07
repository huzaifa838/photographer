import { FieldPath, Timestamp } from "firebase-admin/firestore";
import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { getFirebaseAdmin, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { verifyBearerToken } from "@/lib/firebase/server-auth";
import { hasAdminClaim } from "@/lib/security/admin";
import { adminPhotoStatusSchema } from "@/lib/validation";
import { withApiError } from "@/lib/api-response";

const querySchema = z.object({
  status: adminPhotoStatusSchema.default("pending"),
  cursor: z.string().max(500).optional(),
});
const cursorSchema = z.object({
  createdAt: z.string().datetime(),
  id: z.string().min(1).max(100),
});

export const GET = withApiError("admin/photos:GET", async (request: Request) => {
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

  const search = new URL(request.url).searchParams;
  const parsed = querySchema.safeParse({
    status: search.get("status") ?? undefined,
    cursor: search.get("cursor") ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid moderation query." }, { status: 400 });
  }

  const { db } = getFirebaseAdmin();
  let query: FirebaseFirestore.Query = db.collection("photos");
  if (parsed.data.status !== "all") {
    query = query.where("status", "==", parsed.data.status);
  }
  if (parsed.data.cursor) {
    let decoded: unknown;
    try {
      decoded = JSON.parse(Buffer.from(parsed.data.cursor, "base64url").toString("utf8"));
    } catch {
      return NextResponse.json({ error: "Invalid moderation cursor." }, { status: 400 });
    }
    const cursor = cursorSchema.safeParse(decoded);
    if (!cursor.success) {
      return NextResponse.json({ error: "Invalid moderation cursor." }, { status: 400 });
    }
    query = query.startAfter(
      Timestamp.fromDate(new Date(cursor.data.createdAt)),
      cursor.data.id,
    );
  }

  const pageSize = 24;
  const result = await query
    .orderBy("createdAt", "desc")
    .orderBy(FieldPath.documentId(), "desc")
    .limit(pageSize + 1)
    .get();
  const documents = result.docs.slice(0, pageSize);
  const last = documents.at(-1);
  const ownerIds = [...new Set(
    documents
      .map((document) => document.get("userId"))
      .filter((uid): uid is string => typeof uid === "string"),
  )];
  const profiles = ownerIds.length
    ? await db.getAll(...ownerIds.map((uid) => db.collection("users").doc(uid)))
    : [];
  const profilesByUid = new Map(
    profiles.filter((profile) => profile.exists).map((profile) => [profile.id, profile]),
  );

  return NextResponse.json({
    photos: documents.map((document) => {
      const ownerId = document.get("userId");
      const profile = typeof ownerId === "string" ? profilesByUid.get(ownerId) : undefined;
      return {
        id: document.id,
        title: document.get("title") ?? "",
        description: document.get("description") ?? "",
        altText: document.get("altText") ?? "",
        category: document.get("category") ?? "Nature",
        tags: document.get("tags") ?? [],
        location: document.get("location") ?? "",
        visibility: document.get("visibility") ?? "private",
        status: document.get("status") ?? "published",
        rejectionReason: document.get("rejectionReason") ?? undefined,
        userId: ownerId ?? "",
        username: document.get("username") ?? "",
        displayName: document.get("displayName") ?? "",
        profilePhotoUrl: "",
        profilePhotoPublicId: document.get("profilePhotoPublicId") ?? "",
        publicId: document.get("publicId") ?? "",
        imageUrl: `/api/private/photos/${encodeURIComponent(document.id)}/image`,
        width: document.get("width") ?? 0,
        height: document.get("height") ?? 0,
        createdAt: document.get("createdAt")?.toDate?.().toISOString?.() ?? "",
        updatedAt: document.get("updatedAt")?.toDate?.().toISOString?.() ?? "",
        photographerEmail: profile?.get("email") ?? "",
      };
    }),
    nextCursor:
      result.docs.length > pageSize && last
        ? Buffer.from(JSON.stringify({
            createdAt: last.get("createdAt").toDate().toISOString(),
            id: last.id,
          })).toString("base64url")
        : null,
  }, { headers: { "Cache-Control": "private, no-store" } });
});
