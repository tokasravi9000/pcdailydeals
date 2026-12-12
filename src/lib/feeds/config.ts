import { z } from "zod";
import type { FeedFormat, FieldMapping } from "./fields";

/** Source.config for feed sources. Secrets never live here: URLs may contain {env:NAME} placeholders. */
export const feedConfigSchema = z.object({
  format: z.enum(["csv", "xml", "json"]).default("csv"),
  preset: z.string().optional(),
  /** Remote feed. {env:NAME} is replaced with process.env.NAME at fetch time. */
  url: z.string().optional(),
  /** Uploaded feed, a file name inside FEEDS_DIR. */
  file: z.string().optional(),
  /** Original name of the uploaded file, for display. */
  fileName: z.string().optional(),
  /** CSV: "auto", ",", ";", "\t" or "|". */
  delimiter: z.string().default("auto"),
  /** XML: element per product. JSON: dotted path to the array ("" = the document is the array). */
  itemPath: z.string().default(""),
  /** "rupees" (default) or "paise" when the feed sends integer paise. */
  priceUnit: z.enum(["rupees", "paise"]).default("rupees"),
  /** Safety net: don't mark missing offers out of stock when the feed shrank below this share. */
  vanishThreshold: z.number().min(0).max(1).default(0.5),
});

export type FeedConfig = z.infer<typeof feedConfigSchema>;

export function parseFeedConfig(json: unknown): FeedConfig {
  const parsed = feedConfigSchema.safeParse(json ?? {});
  return parsed.success ? parsed.data : feedConfigSchema.parse({});
}

export function parseMapping(json: unknown): FieldMapping {
  if (!json || typeof json !== "object") return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(json)) if (typeof v === "string" && v.trim()) out[k] = v.trim();
  return out as FieldMapping;
}

export function parseCategoryMapping(json: unknown): Record<string, string> {
  if (!json || typeof json !== "object") return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(json)) if (typeof v === "string") out[k] = v;
  return out;
}

export const formatOf = (type: string): FeedFormat =>
  type === "FEED_XML" ? "xml" : type === "FEED_JSON" ? "json" : "csv";
export const sourceTypeOf = (format: FeedFormat): "FEED_CSV" | "FEED_XML" | "FEED_JSON" =>
  format === "xml" ? "FEED_XML" : format === "json" ? "FEED_JSON" : "FEED_CSV";
