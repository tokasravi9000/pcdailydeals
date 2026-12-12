// A tiny fake shop for testing the crawler locally: npm run crawler:test-shop
// Every request is printed with its user agent, so you can see what the crawler fetched
// (and that it never asks for /private/…).
import http from "node:http";

const PORT = Number(process.env.PORT ?? 4010);

const page = (title, body, head = "") =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>${head}</head><body><h1>${title}</h1>${body}</body></html>`;

const pages = {
  "/robots.txt": [
    "text/plain",
    `# Test shop robots.txt
User-agent: *
Disallow: /private/
Crawl-delay: 1

User-agent: SomeOtherBot
Disallow: /
`,
  ],
  // 1. JSON-LD (what most shops publish for Google)
  "/p/zotac-rtx-5070.html": [
    "text/html",
    page(
      "Zotac Gaming GeForce RTX 5070 Twin Edge OC 12GB",
      "<p class='price'>₹55,499</p><p>In stock · Free shipping</p>",
      `<script type="application/ld+json">${JSON.stringify({
        "@context": "https://schema.org",
        "@type": "Product",
        name: "Zotac Gaming GeForce RTX 5070 Twin Edge OC 12GB",
        brand: { "@type": "Brand", name: "Zotac" },
        mpn: "ZT-B50700H-10M",
        offers: {
          "@type": "Offer",
          price: "55499.00",
          priceCurrency: "INR",
          availability: "https://schema.org/InStock",
          shippingDetails: { "@type": "OfferShippingDetails", shippingRate: { "@type": "MonetaryAmount", value: 0, currency: "INR" } },
        },
      })}</script>`,
    ),
  ],
  // 2. schema.org microdata
  "/p/samsung-990-pro-2tb.html": [
    "text/html",
    page(
      "Samsung 990 PRO 2TB PCIe 4.0 NVMe M.2 SSD",
      `<div itemscope itemtype="https://schema.org/Product"><span itemprop="name">Samsung 990 PRO 2TB</span>
       <div itemprop="offers" itemscope itemtype="https://schema.org/Offer">
         <meta itemprop="priceCurrency" content="INR"><span itemprop="price" content="16899">₹16,899</span>
         <link itemprop="availability" href="https://schema.org/LimitedAvailability">Only 2 left</div></div>`,
    ),
  ],
  // 3. Open Graph product tags only
  "/p/kingston-fury-beast-32gb.html": [
    "text/html",
    page(
      "Kingston Fury Beast DDR5 32GB (2x16GB) 5600MHz CL36",
      "<p>Rs. 10,499</p>",
      `<meta property="og:title" content="Kingston Fury Beast DDR5 32GB (2x16GB) 5600MHz CL36">
       <meta property="product:price:amount" content="10499"><meta property="product:price:currency" content="INR">
       <meta property="product:availability" content="out of stock">`,
    ),
  ],
  // 4. No structured data: needs a price selector (".price-now") in the crawler settings
  "/p/plain-page.html": ["text/html", page("AMD Ryzen 7 9800X3D Desktop Processor", "<span class='price-now'>₹45,990</span> <span class='stock'>In stock</span>")],
  // 5. Disallowed by robots.txt: the crawler must never request it
  "/private/secret-price.html": ["text/html", page("Secret", "<span itemprop='price' content='1'>₹1</span>")],
};

http
  .createServer((req, res) => {
    const path = (req.url ?? "/").split("#")[0];
    console.log(`${new Date().toISOString().slice(11, 19)}  ${req.method} ${path}  — ${req.headers["user-agent"]}`);
    if (path === "/old-link") {
      res.writeHead(301, { location: "/p/zotac-rtx-5070.html" });
      return res.end();
    }
    const hit = pages[path.split("?")[0]];
    if (!hit) {
      res.writeHead(404, { "content-type": "text/html" });
      return res.end(page("Not found", "This product was removed."));
    }
    res.writeHead(200, { "content-type": `${hit[0]}; charset=utf-8` });
    res.end(hit[1]);
  })
  .listen(PORT, "127.0.0.1", () => console.log(`Test shop on http://localhost:${PORT}  (robots.txt disallows /private/)`));
