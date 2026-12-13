import "server-only";
import { parseFeedConfig, parseMapping } from "./config";
import { FeedInputError, openFeed } from "./input";
import { normalizeRow } from "./normalize";
import { readRows } from "./readers";
import { ingestOffers, withImportRun, type ImportSummary, type OfferRow } from "./sink";

export type { ImportSummary } from "./sink";

/**
 * Imports one feed source: streams the rows, upserts offers in batches, records price
 * changes, marks offers that left the feed out of stock, auto-matches exact EANs and
 * refreshes the affected products. Safe to run again at any time (idempotent).
 */
export async function runImport(sourceId: string, opts: { runId?: string } = {}): Promise<ImportSummary> {
  return withImportRun(sourceId, opts, async (ctx) => {
    const config = parseFeedConfig(ctx.source.config);
    const mapping = parseMapping(ctx.source.fieldMapping);
    if (!mapping.title || !mapping.url || !mapping.price) {
      throw new FeedInputError("Map at least the Title, Product URL and Price fields before importing.");
    }
    if (!ctx.source.shop && !mapping.shopName) throw new FeedInputError("Choose the shop of this feed, or map a Shop name column.");

    const input = await openFeed(config);
    async function* rows(): AsyncGenerator<OfferRow> {
      let rowNumber = 0;
      for await (const row of readRows(input, config)) {
        rowNumber++;
        const result = normalizeRow(row, rowNumber, mapping, config);
        yield "error" in result ? { row: rowNumber, error: result.error } : { row: rowNumber, offer: result.offer };
      }
    }
    await ingestOffers(ctx, rows(), {
      full: true,
      vanishThreshold: config.vanishThreshold,
      emptyMessage: "The feed has no rows. Check the format and the item path.",
    });
  });
}
