import "server-only";
import { db } from "@/lib/db";
import { runImport, type ImportSummary } from "@/lib/feeds/import";
import { FLIPKART_ADAPTER, runFlipkart } from "./flipkart/import";

/** Runs any source by its adapter: feeds (CSV/XML/JSON) or the Flipkart Affiliate API. */
export async function runSource(sourceId: string, opts: { runId?: string } = {}): Promise<ImportSummary> {
  const source = await db.source.findUnique({ where: { id: sourceId }, select: { adapter: true } });
  if (source?.adapter === FLIPKART_ADAPTER) return runFlipkart(sourceId, opts);
  return runImport(sourceId, opts);
}
