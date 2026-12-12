import { sitemapUrls, urlsetXml, XML_HEADERS } from "@/lib/seo/sitemap";

/** /sitemaps/<name>.xml: one part of the sitemap (listed in /sitemap.xml). */
export async function GET(_req: Request, { params }: RouteContext<"/sitemaps/[name]">) {
  const { name } = await params;
  const m = /^([a-z0-9-]+)\.xml$/.exec(name);
  const urls = m ? await sitemapUrls(m[1]) : null;
  if (!urls) return new Response("Not found", { status: 404 });
  return new Response(urlsetXml(urls), { headers: XML_HEADERS });
}
