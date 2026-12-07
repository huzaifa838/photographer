import { FieldPath, Timestamp } from "firebase-admin/firestore";
import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { isCloudinaryConfigured } from "@/lib/cloudinary";
import { photoFromDocument, type PhotoDocument } from "@/lib/data";
import { getFirebaseAdmin, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { getSearchTerms, PHOTO_CATEGORIES } from "@/lib/photography";
import { withApiError } from "@/lib/api-response";

const querySchema = z.object({
  category: z.enum(PHOTO_CATEGORIES).optional(),
  search: z.string().trim().max(80).optional(),
  cursor: z.string().max(500).optional(),
});
const cursorSchema = z.object({
  createdAt: z.string().datetime(),
  id: z.string().min(1).max(100),
});

export const GET = withApiError("public/photos:GET", async (request: Request) => {
  await connection();
  const params = new URL(request.url).searchParams;
  const parsed = querySchema.safeParse({
    category: params.get("category") ?? undefined,
    search: params.get("search") ?? undefined,
    cursor: params.get("cursor") ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid gallery query." }, { status: 400 });
  }
  if (!isFirebaseAdminConfigured() || !isCloudinaryConfigured()) {
    return NextResponse.json({ error: "The public gallery is not configured yet." }, { status: 503 });
  }

  const { db } = getFirebaseAdmin();
  let query: FirebaseFirestore.Query = db
    .collection("photos")
    .where("status", "==", "published")
    .where("visibility", "==", "public");
  if (parsed.data.category) query = query.where("category", "==", parsed.data.category);
  if (parsed.data.search) {
    const tokens = getSearchTerms(parsed.data.search);
    if (!tokens.length) return NextResponse.json({ photos: [], nextCursor: null });
    query = query.where("searchTokens", "array-contains-any", tokens);
  }

  if (parsed.data.cursor) {
    let decoded: unknown;
    try {
      decoded = JSON.parse(Buffer.from(parsed.data.cursor, "base64url").toString("utf8"));
    } catch {
      return NextResponse.json({ error: "Invalid gallery cursor." }, { status: 400 });
    }
    const cursor = cursorSchema.safeParse(decoded);
    if (!cursor.success) {
      return NextResponse.json({ error: "Invalid gallery cursor." }, { status: 400 });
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
  return NextResponse.json({
    photos: documents.map((document) =>
      photoFromDocument(document.id, document.data() as PhotoDocument),
    ),
    nextCursor:
      result.docs.length > pageSize && last
        ? Buffer.from(JSON.stringify({
            createdAt: last.get("createdAt").toDate().toISOString(),
            id: last.id,
          })).toString("base64url")
        : null,
  }, { headers: { "Cache-Control": "private, no-store" } });
});
