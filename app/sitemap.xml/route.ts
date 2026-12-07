import { connection } from "next/server";
import { escapeXml, getSiteUrl, xmlResponse } from "@/lib/sitemap";
import { isFirebaseAdminConfigured, getFirebaseAdmin } from "@/lib/firebase/admin";
import { isCloudinaryConfigured } from "@/lib/cloudinary";

const PAGE_SIZE = 50_000;

export async function GET() {
  await connection();
  const siteUrl = getSiteUrl();
  const sitemaps = [`${siteUrl}/sitemap/static.xml`];

  if (isFirebaseAdminConfigured() && isCloudinaryConfigured()) {
    const { db } = getFirebaseAdmin();
    const [photos, profiles] = await Promise.all([
      db.collection("photos")
        .where("status", "==", "published")
        .where("visibility", "==", "public")
        .count()
        .get(),
      db.collection("usernames").count().get(),
    ]);
    const photoPages = Math.ceil(photos.data().count / PAGE_SIZE);
    const profilePages = Math.ceil(profiles.data().count / PAGE_SIZE);
    for (let index = 0; index < photoPages; index += 1) {
      sitemaps.push(`${siteUrl}/sitemap/photos/${index}`);
    }
    for (let index = 0; index < profilePages; index += 1) {
      sitemaps.push(`${siteUrl}/sitemap/photographers/${index}`);
    }
  }

  const entries = sitemaps
    .map((url) => `<sitemap><loc>${escapeXml(url)}</loc></sitemap>`)
    .join("");
  return xmlResponse(`<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries}</sitemapindex>`);
}
