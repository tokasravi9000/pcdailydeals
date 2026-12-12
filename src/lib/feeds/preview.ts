import "server-only";
import { parseFeedConfig, parseMapping } from "./config";
import { FeedInputError, openFeed } from "./input";
import { readField, type RawRow } from "./normalize";
import { readRows } from "./readers";

export type FeedPreview = {
  rows: RawRow[];
  columns: string[];
  categories: { name: string; count: number }[];
  scanned: number;
  complete: boolean;
  error: string | null;
};

/**
 * Reads the start of a feed for the admin: sample rows for the mapping editor, all column
 * names seen, and the feed's categories (from the first `scanLimit` rows) for the category mapping.
 */
export async function previewFeed(source: { config: unknown; fieldMapping: unknown }, sampleSize = 20, scanLimit = 5000): Promise<FeedPreview> {
  const config = parseFeedConfig(source.config);
  const mapping = parseMapping(source.fieldMapping);
  const out: FeedPreview = { rows: [], columns: [], categories: [], scanned: 0, complete: true, error: null };
  const columns = new Set<string>();
  const cats = new Map<string, number>();
  try {
    const input = await openFeed(config);
    for await (const row of readRows(input, config)) {
      out.scanned++;
      if (out.rows.length < sampleSize) out.rows.push(row);
      if (out.scanned <= 200) for (const k of Object.keys(row)) columns.add(k);
      const cat = readField(row, mapping.category);
      if (cat) cats.set(cat, (cats.get(cat) ?? 0) + 1);
      if (out.scanned >= scanLimit) {
        out.complete = false;
        break;
      }
    }
  } catch (e) {
    out.error = e instanceof FeedInputError || (e instanceof Error && /XML|JSON|CSV|Invalid|Unexpected|Parser/i.test(e.message))
      ? (e as Error).message
      : `Could not read the feed: ${e instanceof Error ? e.message : String(e)}`;
  }
  out.columns = [...columns];
  out.categories = [...cats.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 300);
  return out;
}
