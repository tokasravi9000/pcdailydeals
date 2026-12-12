# PCdailydeals — architecture & phase plan

Price comparison for PC components, laptops and digital products.
Market: **India** · Currency: **INR (₹)** · Language: **English** (Hindi can be added later).
Revenue: affiliate links only, no checkout.

The Prisma schema is in [`prisma/schema.prisma`](prisma/schema.prisma).

---

## 1. Decisions

| # | Decision | Plan |
|---|----------|------|
| 1 | Market | India only. All prices in ₹, stored as paise and GST-inclusive, shown in Indian format (₹1,23,456). SEO targets `en-IN`. |
| 2 | URLs | No language prefix: `/gpu/nvidia-rtx-5070`, `/laptops/gaming-laptops`. The code keeps all UI text in one file, so Hindi (`/hi/...`) can be added later without rewriting pages. |
| 3 | Categories | **Created and managed in `/admin`, not hard-coded.** You can add unlimited categories and sub-categories, each with its own spec fields and filters, icon, image, intro text and SEO title/description. Menus, category pages, filters, sitemaps and the import category mapping all update automatically, with no deploy. |
| 4 | Sign in | Auth.js v5 with **e-mail + password** and **Continue with Google (Gmail)**. See section 5. |
| 5 | Seed data | 6 starter categories (GPUs, CPUs, RAM, SSDs, laptops, software and keys) with spec templates, 50 products, 5 fake Indian-style shops (one is a key marketplace), 365 days of price history, plus one admin user. You add more categories from the admin. |
| 6 | Versions | Next.js 16.5 · Prisma 7.10 (8.0 is still a release candidate) · Auth.js v5 (published as beta) · BullMQ 5 · Meilisearch · Recharts 3 · Crawlee 4. |
| 7 | One codebase | One Next.js project. The worker (queues, imports, crawler) is a second entry point in the same repo and shares `src/lib`. |

---

## 2. System architecture

```
                         ┌──────────────────────────────┐
   Visitors / Google ───▶│ Nginx (TLS, gzip, caching)   │
                         └──────────────┬───────────────┘
                                        │
                         ┌──────────────▼───────────────┐
                         │ app: Next.js (SSR / ISR)     │
                         │ • storefront                 │
                         │ • /admin (categories, feeds, │
                         │   matching, shops, reports)  │
                         │ • /api/go/:offerId → clicks  │
                         │ • Auth.js (password, Google) │
                         └──┬─────────┬────────┬────────┘
              reads/writes  │         │ search │ enqueue jobs
                ┌───────────▼──┐ ┌────▼──────┐ ┌▼───────────┐
                │ PostgreSQL   │ │Meilisearch│ │ Redis      │
                │ catalogue,   │ │ products  │ │ BullMQ +   │
                │ offers,      │ │ index +   │ │ login rate │
                │ history      │ │ facets    │ │ limits     │
                └──────▲───────┘ └────▲──────┘ └─────┬──────┘
                       │              │              │ jobs
                ┌──────┴──────────────┴──────────────▼──────────────┐
                │ worker: Node process (BullMQ)                      │
                │  feed-import ─▶ match ─▶ aggregate-prices ─▶ index │
                │  crawl (robots.txt, per-domain rate limit)         │
                │  deals-daily · price-alerts · cleanup              │
                └──────┬────────────────────────────┬───────────────┘
                       │ fetch                      │ send
        ┌──────────────▼──────────────┐   ┌─────────▼─────────┐
        │ Amazon.in (Associates API), │   │ Resend / SMTP     │
        │ affiliate networks          │   │ alerts, password  │
        │ (Cuelinks, EarnKaro,        │   │ reset, verify     │
        │ vCommission, Admitad,       │   └───────────────────┘
        │ Impact), Flipkart, shop     │
        │ APIs, allowed shop pages    │
        └─────────────────────────────┘

  Daily backup: pg_dump → compressed file on the VPS → copy off-site (rclone)
```

### Data flow for one feed row

```
source row ──adapter──▶ NormalizedOffer ──upsert──▶ Offer
                                                     │ new or changed?
                                                     ├─▶ OfferPriceChange (history)
                                                     └─▶ match job
     match:  EAN ─▶ MPN/ASIN ─▶ title + brand + key specs (score 0–1)
             ≥ 0.92 auto-match │ 0.60–0.92 review queue │ < 0.60 unmatched / new product
                                                     │
     aggregate: Product.lowestTotal, offerCount, ProductPriceDaily, search document
```

### Adapters

Every source implements the same interface, so a new network is only a new file:

```ts
interface SourceAdapter {
  key: string;                        // "generic-csv", "cuelinks", "amazon-in", "crawler-cheerio"
  type: SourceType;
  configSchema: z.ZodType;            // drives the admin form
  read(ctx: AdapterContext): AsyncIterable<RawRow>;   // streams, never loads whole feed in memory
  normalize(row: RawRow, mapping: FieldMapping): NormalizedOffer | RowError;
}
```

Indian network presets are default field mappings on top of the generic CSV, XML and
JSON readers. The admin mapping UI loads the first 20 rows of a feed and lets you map
columns, including feed category → your category, by choosing from dropdowns.

### Queues (BullMQ)

| Queue | Trigger | What it does |
|-------|---------|--------------|
| `feed-import` | cron per source | download, stream, normalise, upsert offers, mark vanished offers out of stock |
| `match` | after import | EAN, then MPN/ASIN, then title matching; writes candidates |
| `aggregate` | after match / override | product lowest price, daily history row, search document |
| `search-index` | after aggregate, after category/spec changes | Meilisearch upsert, facet settings per category |
| `deals` | daily 06:00 IST | biggest drops vs. 30-day lowest (24 h and 7 days) |
| `alerts` | after aggregate | e-mail users whose target price is reached (once per alert) |
| `crawl` | cron per allowed domain | Crawlee, robots.txt, ≥ 10 s per request per domain |

---

## 3. Categories from the backend

Admin → **Categories**:

- **Tree:** add, rename, move (drag to reorder or change the parent), hide, and set
  "show in menu". Any depth: *Components → Storage → NVMe SSDs*.
- **Details:** name, short name, slug, icon (picker), image, intro text, meta title and
  description, and a "digital product" switch (turns on seller trust labels).
- **Spec template** per category: add fields such as *VRAM* (number, GB),
  *Chipset* (list: RTX 5060, RTX 5070, …), *Ports* (multi-select) or *Ray tracing*
  (yes/no). Choose for each field whether it is a filter, shown on product cards,
  required, or used by the matcher. Sub-categories inherit the parent's fields, so
  *Gaming laptops* gets every *Laptops* field automatically.
- **Safety:** a category that still has products can't be deleted; you move or hide them
  first. If you change a slug, the old URL redirects to the new one so you don't lose
  SEO. Every change is written to the audit log.
- **After saving:** the menu, sitemap and search filters refresh on their own.

Category management ships early (phase 2) because feed category mapping needs it.

---

## 4. Folder structure

```
pcdailydeals/                    ← this folder (the repo root)
├─ PLAN.md
├─ README.md                     setup, commands, phase notes
├─ .env.example
├─ docker-compose.yml            production: app, worker, postgres, redis, meilisearch, nginx, backup
├─ docker-compose.dev.yml        local: postgres, redis, meilisearch, mailpit
├─ docker/
│  ├─ app.Dockerfile
│  ├─ worker.Dockerfile
│  ├─ nginx/pcdailydeals.conf
│  └─ backup/backup.sh
├─ prisma.config.ts
├─ prisma/
│  ├─ schema.prisma
│  ├─ migrations/
│  └─ seed/                      categories + spec templates, 50 products, 5 shops, 365-day history, admin
├─ public/
├─ docs/
│  ├─ deployment.md              Hostinger VPS step by step (phase 9)
│  ├─ google-sign-in.md          creating the Google OAuth client
│  └─ adding-a-feed.md
└─ src/
   ├─ proxy.ts                   admin + account route guard (Next 16 "proxy", ex-middleware)
   ├─ auth.ts / auth.config.ts   Credentials (password) + Google
   ├─ app/
   │  ├─ (site)/
   │  │  ├─ page.tsx                       home
   │  │  ├─ search/  deals/  compare/  shops/[shop]/  builder/ (phase 10)
   │  │  ├─ (legal)/privacy, terms, contact, grievance, cookies, ranking, affiliate-disclosure
   │  │  ├─ [category]/page.tsx            /gpu, /laptops
   │  │  └─ [category]/[slug]/page.tsx     /gpu/nvidia-rtx-5070 or /laptops/gaming-laptops
   │  │  (site)/(auth)/login, register, forgot-password, reset-password, verify-email
   │  ├─ account/                          profile, password, saved products, alerts, builds
   │  ├─ admin/                            not indexed, ADMIN role only
   │  │  ├─ categories/ (tree, [id] details + spec template)
   │  │  ├─ sources/ (list, new, [id] mapping, runs)
   │  │  ├─ matching/ (review queue)
   │  │  ├─ products/ brands/ shops/ offers/ users/
   │  │  └─ reports/ (clicks, revenue estimate)
   │  ├─ api/
   │  │  ├─ go/[offerId]/route.ts          click tracking + redirect to affiliate URL
   │  │  ├─ search/suggest/route.ts        autocomplete
   │  │  └─ auth/[...nextauth]/route.ts
   │  ├─ sitemap.xml/…                     split by category, built from the DB
   │  └─ robots.ts
   ├─ components/                ui/, layout/, product/, offers/, charts/, filters/, admin/
   ├─ lib/
   │  ├─ db.ts  env.ts  money.ts (₹ formatting)  seo/ (json-ld, metadata)
   │  ├─ auth/                  password hashing, tokens, rate limit, e-mails
   │  ├─ catalog/               cached storefront queries, category tree, spec templates
   │  ├─ search/                Meilisearch client, index settings, document builder
   │  ├─ affiliate/             deep-link builder per network
   │  ├─ matching/              normalise, ean, mpn, title scorer, engine
   │  ├─ sources/
   │  │  ├─ adapter.ts          interface + NormalizedOffer
   │  │  ├─ readers/            csv, xml, json (streaming)
   │  │  ├─ presets/            cuelinks, earnkaro, vcommission, admitad, impact, flipkart
   │  │  ├─ amazon-in.ts  shop-api.ts
   │  │  └─ crawler/            crawlee + robots + domain policy
   │  ├─ jobs/                  queue names, payload types, producers
   │  ├─ email/                 transport + templates
   │  └─ builder/               compatibility rules (phase 10)
   ├─ worker/
   │  ├─ index.ts               starts all BullMQ workers + job schedulers
   │  └─ processors/            one file per queue
   └─ generated/prisma/         Prisma client (git-ignored)
```

**Routing note:** fixed routes (`/deals`, `/search`, `/shops`, `/compare`, `/builder`,
`/account`, `/login`, legal pages…) take priority over `[category]`. The admin form
therefore rejects these words as category slugs. For `/[category]/[slug]` a
sub-category is checked first, then a product.

---

## 5. Sign-in (e-mail + password and Google)

| Flow | How it works |
|------|--------------|
| Register | Name, e-mail and password (minimum 8 characters, checked against a list of common passwords). The password is hashed with argon2id. A verification e-mail is sent; the account works straight away, but price alerts only go out once the e-mail is verified. |
| Log in | E-mail + password. Wrong attempts are rate-limited per IP and per e-mail in Redis (5 per 15 minutes). The error message never says whether the e-mail exists. |
| Continue with Google | Standard Google OAuth. If the Google e-mail matches an existing password account, the two are linked into one user, because Google has already verified the address. |
| Forgot password | Single-use reset link valid for 1 hour; only a hash of the token is stored. Resetting signs out all other devices. |
| Sessions | Signed, http-only JWT cookie that lasts 30 days. Changing the password invalidates old sessions through `User.tokenVersion`. |
| Admin | The same login, with `role = ADMIN`. `/admin` is checked both in the proxy and on the server. The first admin comes from the seed (`ADMIN_EMAIL` / `ADMIN_PASSWORD` in `.env`). |
| Account page | Change name or password, set a password on a Google-only account, see linked sign-in methods, delete the account and its data. |

Google needs a one-time setup in Google Cloud Console (an OAuth client ID with
`https://pcdailydeals.com/api/auth/callback/google` as the redirect URI). I'll write it up
step by step in `docs/google-sign-in.md`.

---

## 6. Data model (summary)

Full schema: [`prisma/schema.prisma`](prisma/schema.prisma) (25 tables).

```
Category (tree) ─┬─ SpecField (key, type, unit, options, filter / card / match flags)
                 └─ Product (canonical) ─┬─ ProductIdentifier (EAN / MPN / ASIN / FSN)
                            │            ├─ Offer ◀── Source ── Shop
                            │            │    ├─ OfferPriceChange   raw history, written on change
                            │            │    └─ MatchCandidate     review-queue suggestions
                            │            ├─ ProductPriceDaily       chart table, PK (productId, day)
                            │            ├─ Deal                    generated daily
                            │            ├─ PriceAlert              user or guest (confirmed e-mail)
                            │            └─ Click                   no raw IP, hashed visitor id
Brand (aliases)  DomainPolicy (crawler permissions)  SourceRun (import log)  AuditLog  Setting
User (passwordHash, role, tokenVersion) ─ Account (Google) ─ PasswordResetToken ─ VerificationToken
SavedProduct · Build / BuildItem
```

- **Money:** all amounts are paise in integers. `Offer.total` = price + shipping, used for sorting.
- **Specs:** stored as JSON on the product and validated against the category's spec
  fields. Filterable fields become Meilisearch facets, so a filter you add in the admin
  appears on the category page right away.
- **Price history:** `OfferPriceChange` records every change per shop.
  `ProductPriceDaily` holds the lowest price per product per day and drives the charts
  (30/90/365 days, lowest ever).
- **Deals:** today's price is compared with the **lowest price of the previous 30 days**,
  so a fake "was" price never makes a deal. This also keeps the site clear of the
  "false urgency" and misleading-discount dark patterns named in India's 2023 dark
  patterns guidelines.
- **Marketplace sellers:** `Offer.sellerName` shows who actually sells an Amazon.in or
  Flipkart listing.

---

## 7. Phase plan

Each phase ends with: complete code, commands to run, and how to test.

| Phase | Deliverable | You can test |
|-------|-------------|--------------|
| **1. Setup, DB, Docker, sign-in** ✅ | Next.js 16, TypeScript, Tailwind, Prisma 7 with the first migration, `docker-compose.dev.yml` (Postgres, Redis, Meilisearch, Mailpit), env checks, base layout. **Sign-in:** register, log in, Google, forgot/reset password, verify e-mail, account page. Admin shell. **Seed:** 50 products, 6 categories, 5 shops, 365 days of history. | `docker compose up`, `npm run db:seed`, register, receive the e-mail in Mailpit, log in with Google, open `/admin` as admin |
| **2. Category admin + feed importer** ✅ | Admin category tree, category details, spec template editor, brands. Adapter interface, streaming CSV/XML/JSON readers, Indian network presets, field + category mapping, upsert with row hash, vanished offers, run log, BullMQ worker + schedules, sample feeds. | Create a new category (e.g. "Monitors") with filters, import a sample feed into it, see offers and the run log |
| **3. Matching engine + review queue** ✅ | Brand aliases, EAN checksum, MPN/ASIN, title scorer with spec checks (VRAM, capacity…), thresholds, candidates, admin queue: approve / reject / create new / merge products | Import a feed with tricky names, watch auto-matches, resolve the rest |
| **4. Storefront** ✅ | Meilisearch + typo-tolerant autocomplete, category pages with spec filters, price range, brand, in-stock and sort, product page (offers table, history chart 30/90/365 + lowest ever, specs, similar products), compare 2–4, shop pages, `/api/go` click redirect | Search "rtx 5070", or the typo "rtx 5007"; filter by VRAM; click "Go to shop" |
| **5. Alerts + deals** ✅ | Price alerts (logged-in or guest with e-mail confirmation, unsubscribe link), alert e-mails, daily deals job, deals page (24 h / 7 days), saved products | Set an alert, change a price in the admin, receive the e-mail in Mailpit |
| **6. Rest of admin + click tracking** ✅ | Products, shops (logo, affiliate template, commission), offer override/hide, users and roles, reports: clicks per shop/product/day and estimated revenue | Hide an offer, set a price override, view the click report |
| **7. Crawler** ✅ | cheerio (Playwright only when needed; built on cheerio directly instead of Crawlee, so robots.txt, rate limits and the SSRF guard stay in our hands), robots.txt, per-domain rate limit, honest user agent `PCdailydealsBot/1.0 (+https://pcdailydeals.com/bot)`, domain must be allowed in the admin, extracts only price, stock and shipping, `/bot` info page | Crawl a local test page; confirm a disallowed path is skipped |
| **8. SEO + legal** ✅ | Sitemaps must skip `noindex` products. Metadata, canonical tags, JSON-LD Product + AggregateOffer + BreadcrumbList, OG images, split sitemaps, robots.txt, generated page text (specs summary, price trend), "updated X min ago", affiliate disclosure, cookie consent, legal pages for India (below) | Rich Results Test on a product page, Lighthouse on mobile |
| **9. VPS deployment** | Production Dockerfiles, `docker-compose.yml`, Nginx + Let's Encrypt (auto-renew), firewall, daily `pg_dump` backups with retention + off-site copy, update script, `docs/deployment.md` for Hostinger Ubuntu 26.04 | Follow the guide on the VPS |
| **10. PC builder** | Slot picker, compatibility checks (CPU socket ↔ motherboard, RAM type, PSU wattage with headroom, GPU length ↔ case, cooler height), cheapest total across shops, save and share builds | Build a PC, see warnings and the total |

---

## 8. Legal pages for India (phase 8)

- **Privacy policy** under the **Digital Personal Data Protection Act 2023** and its 2025
  Rules: what data you collect and why, consent, deleting an account, and a contact for
  data requests.
- **Grievance officer** page (name, e-mail, response time), required under the IT Rules 2021.
- **Terms of use** and **contact**.
- **Affiliate disclosure** on every page with offers, following the ASCI guidelines:
  "We may earn a commission when you buy through these links".
- **How we rank offers:** sorted by total price including shipping, plus what changes
  the order (stock, hidden offers). It also states that you are paid by shops but
  payment never changes the order.
- **Price disclaimer** ("prices and stock can change on the shop's site") next to the
  "updated X min ago" time.

Done as templates (each page says so). Have a lawyer check them before launch. Company and grievance officer details come from `.env`.

---

## 9. Things you'll need to arrange yourself (not code)

- **Amazon Associates India.** Sign up at affiliate-program.amazon.in. API access only
  opens after a few qualifying sales through normal links, and Amazon's API version
  changes over time. In phase 2 I'll check the current one before writing the adapter.
  Prices shown from Amazon's API must be refreshed at least every 24 hours.
- **Flipkart Affiliate.** Its program has opened and closed to new members over the
  years, so check whether it's currently accepting sign-ups.
- **Networks for the other Indian shops:** Cuelinks, EarnKaro, vCommission, INRDeals,
  Admitad and Impact give access to many retailers. PC stores such as MD Computers,
  PrimeABGB, Vedant Computers or EliteHubs may need a direct agreement or a product
  feed you request by e-mail.
- **Crawling:** only crawl shops that allow it in both robots.txt and their terms. The
  admin switch is off by default for every domain.
- **Google OAuth client:** created in Google Cloud Console (I'll guide you through it).
- **Docker Desktop** on your Mac for local development (it isn't installed yet).
  Node 24 is already installed.
- **Hosting:** choose Hostinger's India (Mumbai) region for the VPS if it's offered,
  for faster pages in India.
