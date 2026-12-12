import { indexXml, sitemapNames, XML_HEADERS } from "@/lib/seo/sitemap";

/** Sitemap index: one file for pages, one for categories and shops, and product files per top category. */
export async function GET() {
  return new Response(indexXml(await sitemapNames()), { headers: XML_HEADERS });
}
