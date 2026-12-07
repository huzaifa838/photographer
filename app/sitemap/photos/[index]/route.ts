import { FieldPath } from "firebase-admin/firestore";
import { isCloudinaryConfigured } from "@/lib/cloudinary";
import { getFirebaseAdmin, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { escapeXml, getSiteUrl, xmlResponse } from "@/lib/sitemap";

const PAGE_SIZE = 50_000;

export async function GET(
  _request: Request,
  context: { params: Promise<{ index: string }> },
) {
  const { index: rawIndex } = await context.params;
  if (!/^(0|[1-9]\d*)$/.test(rawIndex) || !isFirebaseAdminConfigured() || !isCloudinaryConfigured()) {
    return new Response("Not found", { status: 404 });
  }
  const index = Number(rawIndex);
  if (!Number.isSafeInteger(index)) return new Response("Not found", { status: 404 });
  const { db } = getFirebaseAdmin();
  const collection = db.collection("photos")
    .where("status", "==", "published")
    .where("visibility", "==", "public");
  const count = (await collection.count().get()).data().count;
  if (index >= Math.ceil(count / PAGE_SIZE)) return new Response("Not found", { status: 404 });

  const result = await collection
    .orderBy("createdAt", "desc")
    .orderBy(FieldPath.documentId(), "desc")
    .offset(index * PAGE_SIZE)
    .limit(PAGE_SIZE)
    .get();
  const siteUrl = getSiteUrl();
  const entries = result.docs
    .map((document) => `<url><loc>${escapeXml(`${siteUrl}/photos/${document.id}`)}</loc></url>`)
    .join("");
  return xmlResponse(`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries}</urlset>`);
}
