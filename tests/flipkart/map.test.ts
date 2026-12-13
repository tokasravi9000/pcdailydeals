import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { flipkartProductSchema } from "../../src/lib/sources/flipkart/client";
import { cleanProductUrl, deliveryDaysOf, mapFlipkartProduct } from "../../src/lib/sources/flipkart/map";

// Real API responses (13 Dec 2026), affiliate ID replaced by "testaffid".
const fixture = (name: string) => JSON.parse(readFileSync(new URL(`../fixtures/flipkart/${name}`, import.meta.url), "utf8"));
const product = flipkartProductSchema.parse(fixture("product.json"));
const search = (fixture("search.json").products as unknown[]).map((p) => flipkartProductSchema.parse(p));

describe("mapFlipkartProduct", () => {
  it("maps a real product to an offer in paise", () => {
    const r = mapFlipkartProduct(product);
    assert.ok("offer" in r);
    const o = r.offer;
    assert.equal(o.externalId, "ACCHQMMNQV7TGZTW");
    assert.equal(o.price, 369900, "special price ₹3,699 → 369900 paise");
    assert.equal(o.shipping, 0, "free shipping is 0, not unknown");
    assert.equal(o.stock, "IN_STOCK");
    assert.equal(o.brand, "steelseries");
    assert.equal(o.deliveryDays, 7);
    assert.equal(o.category, "Computers>Computer Peripherals>Keyboards, Mouse & Accessories>Mouse");
    assert.match(o.imageUrl ?? "", /800\/800/);
    assert.equal(o.ean, null);
  });

  it("keeps Flipkart's affiliate link unchanged and stores a clean product URL", () => {
    const r = mapFlipkartProduct(product);
    assert.ok("offer" in r);
    assert.equal(r.offer.affiliateUrl, product.productBaseInfoV1.productUrl);
    assert.match(r.offer.affiliateUrl ?? "", /affid=testaffid/);
    assert.ok(r.offer.url.endsWith("?pid=ACCHQMMNQV7TGZTW"));
    assert.doesNotMatch(r.offer.url, /affid/);
  });

  it("maps every product of a real search response", () => {
    const results = search.map(mapFlipkartProduct);
    assert.equal(results.length, 3);
    assert.ok(results.every((r) => "offer" in r && r.offer.price > 0));
  });

  it("falls back to the selling price when there is no special price", () => {
    const p = structuredClone(product);
    p.productBaseInfoV1.flipkartSpecialPrice = null;
    const r = mapFlipkartProduct(p);
    assert.ok("offer" in r);
    assert.equal(r.offer.price, 699900);
  });

  it("refuses products without a price, URL or rupee price", () => {
    const noPrice = structuredClone(product);
    noPrice.productBaseInfoV1.flipkartSpecialPrice = null;
    noPrice.productBaseInfoV1.flipkartSellingPrice = { amount: 0, currency: "INR" };
    assert.ok("error" in mapFlipkartProduct(noPrice));

    const noUrl = structuredClone(product);
    noUrl.productBaseInfoV1.productUrl = null;
    assert.ok("error" in mapFlipkartProduct(noUrl));

    const usd = structuredClone(product);
    usd.productBaseInfoV1.flipkartSpecialPrice = { amount: 40, currency: "USD" };
    assert.ok("error" in mapFlipkartProduct(usd));
  });

  it("maps stock: false → out of stock, missing → unknown, missing shipping → unknown", () => {
    const p = structuredClone(product);
    p.productBaseInfoV1.inStock = false;
    p.productShippingInfoV1 = null;
    const r = mapFlipkartProduct(p);
    assert.ok("offer" in r);
    assert.equal(r.offer.stock, "OUT_OF_STOCK");
    assert.equal(r.offer.shipping, null);
    p.productBaseInfoV1.inStock = undefined;
    const r2 = mapFlipkartProduct(p);
    assert.ok("offer" in r2);
    assert.equal(r2.offer.stock, "UNKNOWN");
  });
});

describe("helpers", () => {
  it("reads delivery days", () => {
    assert.equal(deliveryDaysOf("Usually Delivered within 7 days."), 7);
    assert.equal(deliveryDaysOf("Delivery in 2-4 days"), 4);
    assert.equal(deliveryDaysOf(""), null);
    assert.equal(deliveryDaysOf(null), null);
  });
  it("cleans product URLs", () => {
    assert.equal(
      cleanProductUrl("https://www.flipkart.com/x/p/itm1?pid=ABC&affid=me&lid=1#top", "ABC"),
      "https://www.flipkart.com/x/p/itm1?pid=ABC",
    );
    assert.equal(cleanProductUrl("https://www.flipkart.com/x/p/itm1", "DEF"), "https://www.flipkart.com/x/p/itm1?pid=DEF");
    assert.equal(cleanProductUrl("not a url", "X"), null);
  });
});
