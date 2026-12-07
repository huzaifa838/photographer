import { getSiteUrl, xmlResponse, escapeXml } from "@/lib/sitemap";

const routes = [
  "/",
  "/explore",
  "/search",
  "/categories",
  "/privacy",
  "/terms",
  "/copyright",
];

export async function GET() {
  const siteUrl = getSiteUrl();
  const entries = routes
    .map((route) => `<url><loc>${escapeXml(`${siteUrl}${route}`)}</loc></url>`)
    .join("");
  return xmlResponse(`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries}</urlset>`);
}
