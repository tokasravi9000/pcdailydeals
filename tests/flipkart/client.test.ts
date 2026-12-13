import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { FlipkartClient, FlipkartError } from "../../src/lib/sources/flipkart/client";

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`../fixtures/flipkart/${name}`, import.meta.url), "utf8"));
const searchProducts = fixture("search.json").products as unknown[];
const oneProduct = fixture("product.json");

type Reply = { status: number; body: unknown };
/** A fake fetch: answers by URL from a table, records every request. */
function fakeFetch(routes: Record<string, Reply | Reply[]>) {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, headers: init?.headers as Record<string, string> });
    const key = Object.keys(routes).find((k) => url.startsWith(k));
    if (!key) return new Response("not found", { status: 404 });
    const r = routes[key];
    const reply = Array.isArray(r) ? (r.length > 1 ? r.shift()! : r[0]) : r;
    return new Response(typeof reply.body === "string" ? reply.body : JSON.stringify(reply.body), { status: reply.status });
  }) as typeof fetch;
  return { impl, calls };
}
const client = (impl: typeof fetch) =>
  new FlipkartClient({ affiliateId: "testaffid", token: "secret-token", fetchImpl: impl, sleep: async () => {}, maxPerSecond: 1000 });

describe("FlipkartClient", () => {
  it("reads the category listing (v1.1.0 URLs) and sends both auth headers", async () => {
    const f = fakeFetch({ "https://affiliate-api.flipkart.net/affiliate/api/testaffid.json": { status: 200, body: fixture("listing.json") } });
    const cats = await client(f.impl).listing();
    assert.deepEqual(cats.map((c) => c.name), ["computer_storage", "laptops", "mobiles", "tablets"]);
    assert.match(cats[1].feedUrl ?? "", /\/feeds\/testaffid\/category\//);
    assert.equal(f.calls[0].headers["Fk-Affiliate-Id"], "testaffid");
    assert.equal(f.calls[0].headers["Fk-Affiliate-Token"], "secret-token");
  });

  it("follows nextUrl through every feed page until it is empty", async () => {
    const f = fakeFetch({
      "https://feed/page1": { status: 200, body: { products: searchProducts, nextUrl: "https://feed/page2" } },
      "https://feed/page2": { status: 200, body: { products: [oneProduct, { broken: true }], nextUrl: "https://feed/page3" } },
      "https://feed/page3": { status: 200, body: { products: [], nextUrl: null } },
    });
    const pages = [];
    for await (const page of client(f.impl).feedPages("https://feed/page1")) pages.push(page);
    assert.equal(pages.length, 3);
    assert.deepEqual(pages.map((p) => p.products.length), [3, 1, 0]);
    assert.equal(pages[1].invalid, 1, "a malformed product is counted, not thrown");
  });

  it("stops when Flipkart sends the same nextUrl again", async () => {
    const f = fakeFetch({ "https://feed/loop": { status: 200, body: { products: searchProducts, nextUrl: "https://feed/loop" } } });
    let n = 0;
    for await (const page of client(f.impl).feedPages("https://feed/loop")) n += page.products.length ? 1 : 0;
    assert.equal(n, 1);
  });

  it("retries 429 and 5xx, then succeeds", async () => {
    const f = fakeFetch({
      "https://affiliate-api.flipkart.net/affiliate/1.0/search.json": [
        { status: 429, body: "slow down" },
        { status: 503, body: "busy" },
        { status: 200, body: { products: searchProducts } },
      ],
    });
    const c = client(f.impl);
    const r = await c.search("ryzen", 3);
    assert.equal(r.length, 3);
    assert.equal(c.requests, 3);
  });

  it("gives up after the retries with Flipkart's status, without the token", async () => {
    const f = fakeFetch({ "https://feed/down": { status: 500, body: "<html>Error 500</html>" } });
    await assert.rejects(
      async () => {
        for await (const _ of client(f.impl).feedPages("https://feed/down?expiresAt=1&sig=abc")) void _;
      },
      (e: unknown) => e instanceof FlipkartError && e.status === 500 && !e.message.includes("secret-token") && !e.message.includes("sig=abc"),
    );
    assert.equal(f.calls.length, 4, "1 try + 3 retries");
  });

  it("does not retry a refused token", async () => {
    const f = fakeFetch({ "https://affiliate-api.flipkart.net/affiliate/1.0/search.json": { status: 401, body: "no" } });
    await assert.rejects(() => client(f.impl).search("x"), (e: unknown) => e instanceof FlipkartError && e.status === 401);
    assert.equal(f.calls.length, 1);
  });

  it("product(): the product by ID, or null when Flipkart doesn't have it", async () => {
    const f = fakeFetch({ "https://affiliate-api.flipkart.net/affiliate/1.0/product.json?id=ACCHQMMNQV7TGZTW": { status: 200, body: oneProduct } });
    const c = client(f.impl);
    assert.equal((await c.product("ACCHQMMNQV7TGZTW"))?.productBaseInfoV1.productId, "ACCHQMMNQV7TGZTW");
    assert.equal(await c.product("NOPE"), null);
  });

  it("reports a feed error message from Flipkart", async () => {
    const f = fakeFetch({ "https://feed/delta": { status: 200, body: { category: "6bo-b5g", version: -1, error: "Invalid category" } } });
    await assert.rejects(async () => {
      for await (const _ of client(f.impl).feedPages("https://feed/delta")) void _;
    }, /Invalid category/);
  });
});
