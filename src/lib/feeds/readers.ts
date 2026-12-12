import "server-only";
import { Readable } from "node:stream";
import { parse as parseCsv } from "csv-parse";
import { SaxesParser } from "saxes";
import { pick } from "stream-json/filters/pick.js";
import { streamArray } from "stream-json/streamers/stream-array.js";
import { parser as jsonParser } from "stream-json";
import type { FeedConfig } from "./config";
import type { RawRow } from "./normalize";

/**
 * Streaming readers: every format becomes an async stream of flat rows (column → string),
 * so feeds far larger than memory import in constant memory.
 */
export function readRows(input: Readable, config: FeedConfig): AsyncGenerator<RawRow> {
  switch (config.format) {
    case "xml":
      return readXml(input, config.itemPath || "item");
    case "json":
      return readJson(input, config.itemPath);
    default:
      return readCsv(input, config.delimiter);
  }
}

// ───────────── CSV ─────────────

const DELIMITERS = [",", ";", "\t", "|"];

/** Picks the delimiter that occurs most often in the header line. */
export function sniffDelimiter(headerLine: string) {
  let best = ",";
  let bestCount = 0;
  for (const d of DELIMITERS) {
    const count = headerLine.split(d).length - 1;
    if (count > bestCount) {
      best = d;
      bestCount = count;
    }
  }
  return best;
}

async function* readCsv(input: Readable, delimiter: string): AsyncGenerator<RawRow> {
  const it = input[Symbol.asyncIterator]();
  const first = await it.next();
  if (first.done) return;
  const head = Buffer.isBuffer(first.value) ? first.value : Buffer.from(first.value);
  const delim = delimiter === "auto" || !delimiter ? sniffDelimiter(head.toString("utf8").split(/\r?\n/)[0]) : delimiter === "\\t" ? "\t" : delimiter;

  const source = Readable.from(
    (async function* () {
      yield head;
      for (let r = await it.next(); !r.done; r = await it.next()) yield r.value;
    })(),
  );
  const csv = source.pipe(
    parseCsv({
      columns: (header: string[]) => header.map((h) => h.trim()),
      delimiter: delim,
      bom: true,
      relax_column_count: true,
      relax_quotes: true,
      skip_empty_lines: true,
      trim: true,
    }),
  );
  try {
    for await (const record of csv) yield record as RawRow;
  } finally {
    csv.destroy();
    source.destroy();
    input.destroy();
  }
}

// ───────────── XML ─────────────

/**
 * One row per `itemName` element (matched with or without namespace prefix). Inside it:
 *   <g:price>…</g:price>                    → "g:price"
 *   <g:shipping><g:price>…                  → "g:shipping/g:price"
 *   <offer id="1">                          → "@id"
 *   <picture>…</picture> (repeated)         → first one wins
 *   <param name="Colour">Black</param>      → "param" and "param[Colour]"
 */
async function* readXml(input: Readable, itemName: string): AsyncGenerator<RawRow> {
  const parser = new SaxesParser({ xmlns: false, position: false });
  const ready: RawRow[] = [];
  let row: RawRow | null = null;
  let depth = 0; // depth inside the current item
  const stack: { name: string; nameAttr?: string; text: string }[] = [];
  let failure: Error | null = null;

  const local = (q: string) => q.slice(q.indexOf(":") + 1);
  const matches = (q: string) => q === itemName || local(q) === itemName;

  parser.on("opentag", (tag) => {
    if (!row) {
      if (matches(tag.name)) {
        row = {};
        depth = 0;
        for (const [k, v] of Object.entries(tag.attributes)) row[`@${k}`] = String(v);
      }
      return;
    }
    depth++;
    const attrs = tag.attributes as Record<string, string>;
    stack.push({ name: tag.name, nameAttr: attrs.name, text: "" });
    const key = stack.map((s) => s.name).join("/");
    for (const [k, v] of Object.entries(attrs)) if (row[`${key}@${k}`] === undefined) row[`${key}@${k}`] = String(v);
  });
  const onText = (t: string) => {
    if (row && stack.length) stack[stack.length - 1].text += t;
  };
  parser.on("text", onText);
  parser.on("cdata", onText);
  parser.on("closetag", (tag) => {
    if (!row) return;
    if (depth === 0 && matches(tag.name)) {
      ready.push(row);
      row = null;
      return;
    }
    const key = stack.map((s) => s.name).join("/");
    const node = stack.pop();
    depth--;
    if (!node) return;
    const text = node.text.trim();
    if (text && row[key] === undefined) row[key] = text;
    if (text && node.nameAttr && row[`${key}[${node.nameAttr}]`] === undefined) row[`${key}[${node.nameAttr}]`] = text;
  });
  parser.on("error", (e) => {
    failure = e;
  });

  const decoder = new TextDecoder("utf-8");
  try {
    for await (const chunk of input) {
      parser.write(typeof chunk === "string" ? chunk : decoder.decode(chunk, { stream: true }));
      if (failure) throw new Error(`XML error: ${(failure as Error).message}`);
      while (ready.length) yield ready.shift()!;
    }
    parser.write(decoder.decode());
    parser.close();
    if (failure) throw new Error(`XML error: ${(failure as Error).message}`);
    while (ready.length) yield ready.shift()!;
  } finally {
    input.destroy();
  }
}

// ───────────── JSON ─────────────

/** Flattens nested objects: { price: { amount: 5 } } → { "price.amount": "5" }. Arrays of values join with " | ". */
export function flatten(value: unknown, prefix = "", out: RawRow = {}, depth = 0): RawRow {
  if (value === null || value === undefined) return out;
  if (Array.isArray(value)) {
    if (value.every((v) => v === null || typeof v !== "object")) {
      if (prefix) out[prefix] = value.filter((v) => v !== null).map(String).join(" | ");
    } else if (depth < 6) {
      value.slice(0, 20).forEach((v, i) => flatten(v, prefix ? `${prefix}.${i}` : String(i), out, depth + 1));
    }
    return out;
  }
  if (typeof value === "object") {
    if (depth >= 6) return out;
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) flatten(v, prefix ? `${prefix}.${k}` : k, out, depth + 1);
    return out;
  }
  if (prefix) out[prefix] = String(value);
  return out;
}

async function* readJson(input: Readable, itemPath: string): AsyncGenerator<RawRow> {
  const path = itemPath.trim().replace(/^\$\.?/, "");
  const tokens = path ? input.pipe(pick.withParserAsStream({ filter: path })) : input.pipe(jsonParser.asStream());
  const items = tokens.pipe(streamArray.asStream());
  // Errors in the middle stages must reach the consumer.
  tokens.on("error", (e) => items.destroy(e));
  try {
    for await (const item of items as AsyncIterable<{ key: number; value: unknown }>) {
      const v = item.value;
      if (v && typeof v === "object" && !Array.isArray(v)) yield flatten(v);
    }
  } finally {
    items.destroy();
    tokens.destroy();
    input.destroy();
  }
}

/** First `limit` rows, for the admin preview. Stops reading (and downloading) after that. */
export async function readSample(input: Readable, config: FeedConfig, limit: number) {
  const rows: RawRow[] = [];
  for await (const row of readRows(input, config)) {
    rows.push(row);
    if (rows.length >= limit) break;
  }
  return rows;
}
