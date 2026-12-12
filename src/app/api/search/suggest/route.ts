import { NextResponse, type NextRequest } from "next/server";
import { categoryIndex, getAllCategories } from "@/lib/catalog/categories";
import { productPath } from "@/lib/catalog/paths";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { searchCatalog } from "@/lib/search/query";
import { tokenize, wordScore } from "@/lib/search/text";
import type { Suggestion } from "@/lib/search/types";


/** Autocomplete for the search box: up to 6 products and 3 categories. */
export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  const headers = { "Cache-Control": "private, max-age=30", "X-Robots-Tag": "noindex" };
  if (q.length < 2) return NextResponse.json({ products: [], categories: [] } satisfies Suggestion, { headers });

  // Generous: one keystroke is one request (debounced in the browser).
  const rl = await rateLimit(`suggest:${clientIp(request.headers)}`, 120, 60);
  if (!rl.ok) return NextResponse.json({ error: "Too many requests" }, { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } });

  const [{ hits }, all] = await Promise.all([searchCatalog(q), getAllCategories()]);
  const idx = categoryIndex(all);

  const words = tokenize(q);
  const categories = all
    .map((c) => {
      const names = tokenize(`${c.name} ${c.shortName ?? ""} ${c.slug}`);
      const s = words.reduce((sum, w, i) => sum + wordScore(w, names, i === words.length - 1), 0) / words.length;
      return { c, s };
    })
    .filter((x) => x.s >= 0.8)
    .sort((a, b) => b.s - a.s)
    .slice(0, 3)
    .map(({ c }) => ({ name: c.name, path: idx.path(c), icon: c.icon }));

  const products = hits.slice(0, 6).map((p) => {
    const cat = idx.byId.get(p.categoryId);
    return {
      id: p.id,
      name: p.name,
      path: productPath(p.categorySlug, p.slug),
      imageUrl: p.imageUrl,
      price: p.lowestTotal,
      category: cat?.shortName ?? cat?.name ?? "",
      icon: cat?.icon ?? null,
      inStock: p.inStockCount > 0,
    };
  });

  return NextResponse.json({ products, categories } satisfies Suggestion, { headers });
}
