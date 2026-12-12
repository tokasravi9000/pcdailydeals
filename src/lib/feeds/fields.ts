/**
 * The fields a feed row is mapped to. Shared by the importer and the admin mapping UI.
 *
 * A mapping value is one of:
 *   "column"          a CSV column, XML element path (g:price, shipping/g:price, @id) or JSON path (a.b.c)
 *   "col_a|col_b"     the first non-empty of several columns
 *   "=text"           a fixed value for every row (e.g. "=in stock")
 */
export const FEED_FIELDS = [
  { key: "externalId", label: "Shop product ID", required: false, hint: "The shop's own ID. If empty, the product URL is used." },
  { key: "title", label: "Title", required: true },
  { key: "url", label: "Product URL", required: true },
  { key: "price", label: "Price", required: true, hint: "₹, GST included. “₹1,29,999.00”, “129999 INR” are fine." },
  { key: "salePrice", label: "Sale price", required: false, hint: "Used instead of the price when lower." },
  { key: "shipping", label: "Shipping cost", required: false, hint: "Empty → the shop's default shipping." },
  { key: "stock", label: "Availability", required: false, hint: "in stock / out of stock / preorder / a quantity." },
  { key: "deliveryDays", label: "Delivery time", required: false, hint: "Days, e.g. “2-4 days” (the larger number is used)." },
  { key: "brand", label: "Brand", required: false },
  { key: "ean", label: "EAN / GTIN / UPC", required: false, hint: "Used for exact matching to products." },
  { key: "mpn", label: "MPN / model number", required: false },
  { key: "category", label: "Shop category", required: false, hint: "Mapped to our categories below." },
  { key: "imageUrl", label: "Image URL", required: false },
  { key: "affiliateUrl", label: "Tracked (affiliate) URL", required: false, hint: "When the network already gives a tracking link." },
  { key: "sellerName", label: "Marketplace seller", required: false },
  { key: "shopName", label: "Shop name", required: false, hint: "Only for multi-shop feeds without a fixed shop." },
  { key: "digitalRegion", label: "Region (digital)", required: false, hint: "e.g. India, Global." },
] as const;

export type FeedFieldKey = (typeof FEED_FIELDS)[number]["key"];
export type FieldMapping = Partial<Record<FeedFieldKey, string>>;

export const FEED_FORMATS = [
  { value: "csv", label: "CSV / TSV" },
  { value: "xml", label: "XML (Google Merchant, YML, …)" },
  { value: "json", label: "JSON" },
] as const;
export type FeedFormat = (typeof FEED_FORMATS)[number]["value"];

/** Category mapping value that drops every row of that feed category. */
export const SKIP_CATEGORY = "-";
