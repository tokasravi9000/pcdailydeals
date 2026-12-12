import { presetById } from "./presets";
import type { FeedFormat } from "./fields";

/**
 * Downloadable starter files for the "New source" form. Their column / element names are exactly
 * the ones of the matching preset, so choosing that preset maps every field without edits.
 * The rows are fake (.example shops) and only show what each column accepts.
 */
export const FEED_TEMPLATES: Record<FeedFormat, { file: string; preset: string; type: string; label: string }> = {
  csv: { file: "feed-template.csv", preset: "generic-csv", type: "text/csv; charset=utf-8", label: "CSV template" },
  json: { file: "feed-template.json", preset: "generic-json", type: "application/json; charset=utf-8", label: "JSON template" },
  xml: { file: "feed-template.xml", preset: "google-merchant-xml", type: "application/xml; charset=utf-8", label: "XML template (Google Merchant)" },
};

type Row = {
  id: string; title: string; url: string; price: string; sale_price: string; shipping: string; stock: string;
  delivery_days: string; brand: string; ean: string; mpn: string; category: string; image_url: string; seller: string;
};

/** One row per thing worth showing: sale price + free shipping, paid shipping, a quantity, out of stock. */
const ROWS: Row[] = [
  {
    id: "SKU-1001", title: "Zotac Gaming GeForce RTX 5070 Twin Edge OC 12GB GDDR7", url: "https://yourshop.example/p/zotac-rtx-5070-twin-edge-oc",
    price: "₹58,499.00", sale_price: "₹56,999", shipping: "0", stock: "in stock", delivery_days: "1-2 days", brand: "ZOTAC",
    ean: "2000000010014", mpn: "ZT-B50700H-10M", category: "Graphics Cards", image_url: "https://yourshop.example/img/zt-b50700h-10m.jpg", seller: "",
  },
  {
    id: "SKU-1002", title: "AMD Ryzen 7 9700X Desktop Processor", url: "https://yourshop.example/p/amd-ryzen-7-9700x",
    price: "31990", sale_price: "", shipping: "99", stock: "12", delivery_days: "3", brand: "AMD",
    ean: "", mpn: "100-100001404WOF", category: "Processors", image_url: "", seller: "",
  },
  {
    id: "SKU-1003", title: "Samsung 990 PRO 2TB PCIe 4.0 NVMe M.2 SSD", url: "https://yourshop.example/p/samsung-990-pro-2tb",
    price: "17,099", sale_price: "", shipping: "", stock: "out of stock", delivery_days: "", brand: "Samsung",
    ean: "2000000010038", mpn: "MZ-V9P2T0BW", category: "SSDs", image_url: "", seller: "Partner Seller Pvt Ltd",
  },
];

const csvCell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

function csv() {
  // Column order = the Generic CSV preset's mapping, so the preview lines up with the file.
  const cols = Object.values(presetById("generic-csv")!.mapping) as (keyof Row)[];
  const lines = [cols.join(","), ...ROWS.map((r) => cols.map((c) => csvCell(r[c])).join(","))];
  // BOM so Excel opens ₹ correctly; the importer strips it.
  return "﻿" + lines.join("\r\n") + "\r\n";
}

function json() {
  const num = (s: string) => (s ? Number(s.replace(/[^\d.]/g, "")) : undefined);
  const items: Record<string, unknown>[] = ROWS.map((r) => ({
    id: r.id, title: r.title, url: r.url, price: num(r.sale_price || r.price), shipping: num(r.shipping), stock: r.stock,
    delivery_days: r.delivery_days || undefined, brand: r.brand, ean: r.ean || undefined, mpn: r.mpn || undefined,
    category: r.category, image: r.image_url || undefined, seller: r.seller || undefined,
  }));
  items.push({
    id: "SKU-2001", title: "Microsoft Windows 11 Pro – Digital Licence (1 PC)", url: "https://yourshop.example/p/windows-11-pro",
    price: 3099, stock: "in stock", delivery_days: "0", brand: "Microsoft", category: "Operating Systems", region: "India",
  });
  return JSON.stringify({ items }, null, 2) + "\n";
}

function xml() {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const inr = (s: string) => `${s.replace(/[^\d.]/g, "")} INR`;
  const stock = (s: string) => (/out/.test(s) ? "out_of_stock" : "in_stock");
  const items = ROWS.map((r) => {
    const tag = (name: string, v: string) => (v ? `      <g:${name}>${esc(v)}</g:${name}>\n` : "");
    return (
      "    <item>\n" +
      tag("id", r.id) + tag("title", r.title) + tag("link", r.url) + tag("price", inr(r.price)) +
      (r.sale_price ? tag("sale_price", inr(r.sale_price)) : "") + tag("availability", stock(r.stock)) +
      (r.shipping ? `      <g:shipping><g:country>IN</g:country><g:price>${inr(r.shipping)}</g:price></g:shipping>\n` : "") +
      tag("brand", r.brand) + tag("gtin", r.ean) + tag("mpn", r.mpn) + tag("product_type", r.category) + tag("image_link", r.image_url) +
      "    </item>\n"
    );
  }).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>Your shop product feed</title>
    <link>https://yourshop.example</link>
    <description>Template: one &lt;item&gt; per product</description>
${items}  </channel>
</rss>
`;
}

export function feedTemplate(format: FeedFormat) {
  return { ...FEED_TEMPLATES[format], body: format === "csv" ? csv() : format === "json" ? json() : xml() };
}
