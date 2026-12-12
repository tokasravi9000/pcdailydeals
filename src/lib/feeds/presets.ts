import type { FeedFormat, FieldMapping } from "./fields";

/**
 * Starting points for common feed layouts. Networks change their column names, so every
 * preset is a suggestion: check the preview and adjust the mapping before the first run.
 */
export type FeedPreset = {
  id: string;
  label: string;
  format: FeedFormat;
  delimiter?: string;
  /** XML: the element that wraps one product. JSON: dotted path to the products array ("" = root array). */
  itemPath?: string;
  mapping: FieldMapping;
  note: string;
};

export const FEED_PRESETS: FeedPreset[] = [
  {
    id: "generic-csv",
    label: "Generic CSV (our sample columns)",
    format: "csv",
    delimiter: "auto",
    mapping: {
      externalId: "id", title: "title", url: "url", price: "price", salePrice: "sale_price", shipping: "shipping",
      stock: "stock", deliveryDays: "delivery_days", brand: "brand", ean: "ean", mpn: "mpn", category: "category",
      imageUrl: "image_url", sellerName: "seller",
    },
    note: "Matches samples/feeds/*.csv. Any CSV works: pick the columns in the mapping.",
  },
  {
    id: "google-merchant-xml",
    label: "Google Merchant Center XML (RSS 2.0)",
    format: "xml",
    itemPath: "item",
    mapping: {
      externalId: "g:id", title: "g:title|title", url: "g:link|link", price: "g:price", salePrice: "g:sale_price",
      shipping: "g:shipping/g:price", stock: "g:availability", brand: "g:brand", ean: "g:gtin", mpn: "g:mpn",
      category: "g:product_type|g:google_product_category", imageUrl: "g:image_link",
    },
    note: "Many Indian shops publish this for Google Shopping. Verify the field names in the preview.",
  },
  {
    id: "yml-xml",
    label: "YML / Admitad XML (offer elements)",
    format: "xml",
    itemPath: "offer",
    mapping: {
      externalId: "@id", title: "name|model", url: "url", price: "price", stock: "@available", brand: "vendor",
      ean: "barcode", mpn: "vendorCode", category: "categoryId", imageUrl: "picture",
    },
    note: "Yandex Market Language, used by Admitad and others. Categories arrive as IDs: map them below. Verify/adjust.",
  },
  {
    id: "awin-csv",
    label: "Awin-style product feed (CSV)",
    format: "csv",
    delimiter: "auto",
    mapping: {
      externalId: "merchant_product_id|aw_product_id", title: "product_name", url: "merchant_deep_link",
      affiliateUrl: "aw_deep_link", price: "search_price", shipping: "delivery_cost", stock: "in_stock|stock_status",
      deliveryDays: "delivery_time", brand: "brand_name", ean: "ean|product_GTIN", mpn: "mpn|model_number",
      category: "merchant_category|category_name", imageUrl: "merchant_image_url|aw_image_url",
    },
    note: "Column names of Awin-type networks. The columns you get depend on the feed you configure there. Verify/adjust.",
  },
  {
    id: "flipkart-json",
    label: "Flipkart Affiliate API product feed (JSON)",
    format: "json",
    itemPath: "products",
    mapping: {
      externalId: "productBaseInfoV1.productId", title: "productBaseInfoV1.title", url: "productBaseInfoV1.productUrl",
      price: "productBaseInfoV1.flipkartSpecialPrice.amount|productBaseInfoV1.flipkartSellingPrice.amount",
      shipping: "productShippingInfoV1.shippingCharges.amount", stock: "productBaseInfoV1.inStock",
      brand: "productBaseInfoV1.productBrand", category: "productBaseInfoV1.categoryPath",
      imageUrl: "productBaseInfoV1.imageUrls.800x800|productBaseInfoV1.imageUrls.400x400|productBaseInfoV1.imageUrls.200x200",
      sellerName: "productShippingInfoV1.sellerName",
    },
    note: "Shape of the Flipkart affiliate product feed as documented; product URLs from the API already carry your affiliate ID. Verify/adjust against a real response.",
  },
  {
    id: "generic-json",
    label: "Generic JSON (array of objects)",
    format: "json",
    itemPath: "items",
    mapping: {
      externalId: "id", title: "title", url: "url", price: "price", shipping: "shipping", stock: "stock",
      deliveryDays: "delivery_days", brand: "brand", ean: "ean", mpn: "mpn", category: "category", imageUrl: "image",
      sellerName: "seller", digitalRegion: "region",
    },
    note: "Matches samples/feeds/*.json. Nested values use dots: offer.price.amount.",
  },
];

export const presetById = (id: string | undefined) => FEED_PRESETS.find((p) => p.id === id);
