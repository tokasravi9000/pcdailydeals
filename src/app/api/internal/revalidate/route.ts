import { revalidateTag } from "next/cache";
import { CATALOG_TAG } from "@/lib/catalog/tags";
import { isInternalRequest } from "@/lib/feeds/revalidate";

/** Called by the feed worker after an import. Not public: needs the internal token. */
export async function POST(request: Request) {
  if (!isInternalRequest(request.headers.get("authorization"))) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  // Prices changed: never serve the old ones again.
  revalidateTag(CATALOG_TAG, { expire: 0 });
  return Response.json({ ok: true });
}
