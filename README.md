# PCdailydeals

Price comparison for PC components, laptops and software in India: compare shop prices, follow price
history and get price drop alerts. Revenue comes from affiliate links.

- Architecture, data model and phase plan: [PLAN.md](PLAN.md)
- Google sign-in setup: [docs/google-sign-in.md](docs/google-sign-in.md)

**Stack:** Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind CSS 4 · PostgreSQL + Prisma 7 ·
Auth.js v5 (e-mail + password, Google) · Redis + BullMQ (feed imports) · Meilisearch (phase 4)

---

**User guide with screenshots of every page:** [docs/user-guide.md](docs/user-guide.md). Staff can also read it inside the admin panel at `/admin/help` (rendered from the same file at runtime, so deploy the `docs/` folder with the app).

## Status: phases 1 to 8 done

| Done | What |
|------|------|
| ✅ | Project setup, design tokens (light + dark), base layout, home page |
| ✅ | Database schema (25 tables) and first migration |
| ✅ | Docker Compose for local services (Postgres, Redis, Meilisearch, Mailpit) |
| ✅ | Sign-in: register, log in, Google, e-mail confirmation, forgot/reset password, account page (name, password, log out everywhere, delete account) |
| ✅ | Security: argon2id passwords, rate limits, no e-mail enumeration, single-use hashed tokens, sessions end on password change, open-redirect guard |
| ✅ | Admin shell with dashboard (admin role only) |
| ✅ | Seed: 6 categories with spec templates, 23 brands, 8 fake shops (3 of them empty, for the sample feeds), 50 products, 171 offers, 365 days of price history, first admin |

### Phase 2: catalogue admin and feed importer

| Done | What |
|---|---|
| ✅ | **Categories** (`/admin/categories`): tree with reorder, create/edit (parent, icon, intro, SEO texts, active, in menu, digital), max 3 levels, no cycles, reserved slugs blocked. Renaming or moving a category keeps old links working (308 redirect, filters kept). Delete only when empty |
| ✅ | **Spec templates**: fields per category (number + unit, one-of-list, several-of-list, text, yes/no), inherited by sub-categories; flags for filter, variant key, shown on cards, required. Changes show on the site immediately |
| ✅ | **Brands** (`/admin/brands`): name, slug, logo, aliases for feed spellings (an alias can belong to one brand only) |
| ✅ | **Feed sources** (`/admin/sources`): CSV/TSV, XML (Google Merchant, YML…), JSON; file upload (≤ 50 MB, .gz ok) or URL (with `{env:NAME}` for keys, private networks blocked); presets; preview with a **live** field-mapping editor; category mapping (incl. “don't import”); schedules |
| ✅ | **Importer**: streaming readers (constant memory), Indian price formats (₹1,29,999.00), GTIN check digits, stock words/quantities, sale price, shop default shipping; batches of 500; unchanged rows skipped by hash; price-history row on every price/stock change; offers missing from the feed → out of stock (unless the feed shrank by half — then it warns); exact-EAN auto-match; **no duplicate offers**: a shop gets each product once — a row with the same EAN or product URL (tracking parameters ignored) as an earlier row, or as an offer from another source of the same shop, is skipped and listed under “Duplicates”; product prices + today's chart point refreshed; run log with the first 200 row errors |
| ✅ | **Queue**: BullMQ worker (`npm run worker`) with schedules in India time; without Redis, “Run now” imports inside the web server. CLI: `npm run feeds:import` |

### Phase 3: matching engine and review queue

| Done | What |
|---|---|
| ✅ | **Matcher** (`src/lib/matching/`), run after every feed import and with *Run matcher* / `npm run matching:run`: 1) EAN with checksum, 2) MPN of the same brand, Amazon ASIN, Flipkart FSN, 3) title score = title words 70 % + brand 10 % + the category's *match* specs 20 % (VRAM, capacity, chipset, RAM type, cores…). Brands are recognised from the feed's brand column or the start of the title, including the aliases in *Brands* |
| ✅ | **Clash rules:** another brand, a different match spec (8 GB vs 16 GB, RTX 5070 vs 5070 Ti, DDR4 vs DDR5), a variant word on one side only (Ti, Super, XT, Pro, Plus, Max…), another model number (5070 vs 5080) or screen size / Hz / W cap the score at 50 %, so look-alikes are never matched automatically |
| ✅ | **Thresholds:** ≥ 92 % matched automatically, 60–92 % *Needs review*, lower *No match*. Admins can change them on the queue page. Two products within 3 points of each other always go to review |
| ✅ | **Queue** (`/admin/matching`): tabs *Needs review*, *No match*, *Auto-matched by title* (spot-check, least certain first) and *Ignored*; search by title, EAN, MPN or shop ID; filter by feed. Each offer shows its suggestions with score and reasons (✓ / ✕ chips). Actions: *This one*, *Not this one* (remembered, never suggested again), *Assign to a product…* (search), *Create new product* (draft with name, category, brand and the specs the title states), *Ignore offer*, *Wrong match*, *Back to the queue*, and bulk-approve ticked offers |
| ✅ | **Learning:** approving teaches the product the offer's EAN, MPN, ASIN or FSN, so the next import matches by identifier |
| ✅ | **Merge products** (`/admin/matching/merge`, or *Merge into another…* in the product list): offers, identifiers, price history (lower price per day wins), alerts, saved lists, builds, clicks and relations move; the old URL redirects (308); the old product is kept as *Merged* |

### Phase 6: rest of the admin and click reports

| Done | What |
|---|---|
| ✅ | **Products** (`/admin/products`): search by name, slug, EAN or MPN; filter by category (incl. sub-categories), brand, status; 6 sort orders; 25 per page; thumbnail, lowest price, offers, status, last update; row menu: edit, view, duplicate, publish / draft / archive, delete |
| ✅ | **Product form** (`/admin/products/new`, `/admin/products/<id>/edit`), six tabs. *Basic info:* name, slug that follows the name until you edit it, category, brand picker with “add new brand”, physical/digital, EAN with check-digit test, MPN, model, short description (160 characters), rich-text description, status, release date. *Specs:* the category's template, required fields enforced only when publishing. *Images:* drag-and-drop upload (JPG/JPEG, PNG, WebP, AVIF, GIF; at least 200 px, 10 MB; checked by content, not file name), WebP in 200/600/1200 px, reorder by dragging, main image, alt text. *Offers:* typed-in offers (shop, URL, affiliate URL, price, shipping, stock, delivery days, condition, seller type, active), live lowest total; feed offers shown read-only (only “active” can change). *SEO:* meta title and description with counters, Google and share previews, canonical URL, share image, **noindex**. *Relations:* related, compatible (stored both ways), variant groups |
| ✅ | **Saving:** the same Zod schema checks the form in the browser and on the server. Sticky bar: *Save draft*, *Publish*, *Save & add another*, *Duplicate*. Drafts autosave to the server every 30 s; published products keep unsaved changes in the browser and offer to restore them. Warning before leaving with unsaved changes |
| ✅ | **No duplicates:** while you type, the form lists products with the same EAN, the same MPN or a very similar name. Saving refuses a second product with the same EAN/MPN, the same slug in a category, two live offers from one shop, or a shop link already used by another product |
| ✅ | **After saving:** prices and today's chart point are recalculated, the site cache is refreshed, Meilisearch is updated (when `MEILI_URL` is set), every change goes to the audit log. A changed slug or category keeps the old URL working (308 redirect) |
| ✅ | **Product page:** image gallery, short and full description, version switcher (variants), “Compatible with”, “You may also like”, condition and seller badges on offers, the admin's SEO texts, `noindex`. Drafts and archived products return 404 |
| ✅ | **Offers** (`/admin/offers`): every offer, with search, shop, state (hidden, manual price, not linked, out of stock) and sort. Offer page: details, price changes, clicks, linked product with *Wrong product — re-match*; **hide** with a reason; **manual price** (optional end date, India time; a note is required) that wins over the feed until cleared. Prices, the product page and search update at once |
| ✅ | **Users & roles** (`/admin/users`): search, filter by role, sign-in methods, alerts and saved counts. User page: change role, *Log out everywhere*, delete account, recent admin actions. Roles: **User**, **Editor** (products, matching, offers, categories, brands) and **Admin** (also users, shops, feeds, reports). You can't change your own role or remove the last admin; staff need a confirmed e-mail |
| ✅ | **Clicks & revenue** (`/admin/reports`): 7 / 30 / 90 days / 1 year, per shop; clicks, visitors, average order value, estimated revenue (order value × conversion × commission of the shop); clicks-per-day chart with table view; per shop; top products; pages where clicks happen; CSV download. Bot clicks are left out and counted separately |
| ✅ | **Shops** (`/admin/shops`): name, slug, website, logo, retailer/marketplace, digital seller label, city, GSTIN, rating, default shipping, free shipping from, delivery days, affiliate network, deep-link template (network link with `{url}`, or `{url}?tag=…` for Amazon / Flipkart), commission and conversion rates, active. Deactivating a shop hides its offers and recalculates prices. Shops with offers, feeds or clicks can't be deleted |

### Phase 4: storefront

| Done | What |
|------|------|
| ✅ | **Category pages** `/gpu`, `/components` (group pages list all child categories): filters generated from each category's spec template (checkbox lists, or min/max ranges for numbers with many values), brand, price range, in stock; counts per option; 5 sort orders; filter chips; pagination; clean shareable URLs; mobile filter panel |
| ✅ | **Product pages** `/gpu/<product>`: lowest price box, offers from every shop (sorted by total incl. shipping, in-stock first, seller trust badges for software keys), price-history chart (30 days / 90 days / 1 year, with a table view), auto-written price summary, grouped specs, similar products, more from the brand, JSON-LD for Google |
| ✅ | **Go to shop** `/api/go/<offerId>`: records the click (no IP stored, bots flagged) and redirects to the affiliate link |
| ✅ | **Search** in the header on every page, with autocomplete (`/api/search/suggest`): up to 6 products with price and 3 matching categories; arrow keys + Enter, Esc, `/` focuses the box; works without JavaScript as a normal form. Forgives typos (“rtx 5007” finds the RTX 5070, “samsng 990” the Samsung 990), joined words (“rtx5070”), EANs and part numbers. Typo matches only show when nothing matches as typed, so “rtx 5070” doesn't list the 5060 |
| ✅ | **Search page** `/search?q=…`: category chips with counts, in stock only, 4 sort orders, pagination, “matches some of your words” when nothing matches all, empty state with category shortcuts. Not indexed by Google |
| ✅ | **Meilisearch** when `MEILI_URL` is set and answering (`npm run search:reindex` builds the index; the worker rebuilds it nightly; product edits update it straight away). **Without Meilisearch** — not installed, down, or slower than 1.5 s — the built-in search takes over with the same rules, so search never breaks. Prices and stock in results always come from the database |
| ✅ | **Compare** 2–4 products: compare button on every product card and product page, a bar at the bottom of the screen with the picked products (kept across pages and tabs), `/compare?ids=…` with price + best shop, cheapest marked, lowest ever, shops, every spec grouped as in the spec template, “Only differences”, remove a column; works across categories (shared specs line up). Not indexed |
| ✅ | **Shop pages** `/shops` (every active shop with product counts and rating) and `/shops/<shop>`: details (delivery, shipping, seller label, GSTIN, website), everything the shop lists with its price, “Cheapest here” or how much more it costs than the lowest, category chips, 4 sort orders. Shop names in the offers table link here |

### Phase 5: price alerts, deals, saved products

| Done | What |
|------|------|
| ✅ | **Price alerts** (*Price alert* on every product page): your price in ₹ with quick picks (−5 / −10 / −15 %, lowest ever). Guests enter an e-mail and get a confirmation link first (double opt-in, valid 7 days; the alert starts only after pressing *Confirm* on the page, so mail scanners can't confirm it). Signed-in users with a confirmed e-mail: active at once. A target at or above today's price is refused. One alert per product and address (setting it again changes the price); max 100 per address |
| ✅ | **Alert e-mails**: sent as soon as the lowest in-stock price reaches the target, after any price change (feed import, manual price, hiding an offer…). One e-mail per alert, then it stops; shows price, shop, target and "lowest ever" when true. Every e-mail has an unsubscribe link and the one-click `List-Unsubscribe` header (Gmail's *Unsubscribe* button); the unsubscribe page can stop one or all alerts of the address. If sending fails, the alert stays on and is retried with the next price change |
| ✅ | **Abuse limits**: 20 alerts per hour per visitor, 5 confirmation e-mails per hour per address, a hidden bot field. Unconfirmed alerts are deleted after 7 days |
| ✅ | **Deals** (`/deals`, *Deals* in the menu, *Price drops* on the home page): last 24 hours (vs yesterday's lowest price) and last 7 days (vs a week ago), with category chips. Only real drops: ≥ 3 % and ≥ ₹100, in stock, and below the 30-day average, so a price that only goes back to normal after a rise never counts. Products whose price went up again since are left out |
| ✅ | **Deals job**: after every feed import, every hour in the worker, and `npm run deals:compute` |
| ✅ | **Saved products** (*Save* on a product page; guests are sent to log in and back) and **My account → Saved products / Price alerts**: current price, lowest-ever badge, change an alert's price, *Watch again* after it was sent, remove. Alerts set as a guest show up in the account once the same e-mail address is confirmed. Deleting the account also deletes those alerts |

### Phase 7: crawler (for shops without a feed)

| Done | What |
|------|------|
| ✅ | **Admin → Shop pages**: link each product to its page at every shop, *Check all prices* (or *Check now* per product), one schedule for all. Linked pages go straight onto their product, no matching. Behind it, one automatic crawler per shop |
| ✅ | **Admin → Crawler**: 1. allowed domains, 2. runs and run log (pages read, new, updated, duplicates, problems, removed) per crawler. Older crawlers (page lists with optional CSS selectors) can still be edited or deleted. Crawlers are kept out of *Feeds & sources* |
| ✅ | **Allowed domains**: a domain is fetched only after an admin adds it and switches *Allow crawling* on, which needs a tick that the shop's terms were checked. Seconds between requests (at least 10) and pages per run per domain; *Check robots.txt now* |
| ✅ | **robots.txt** (RFC 9309): read once a day and cached; rules for `PCdailydealsBot`, else `*`; longest match wins, `*` and `$` supported; `Crawl-delay` respected. No robots.txt (4xx) = allowed; server error or unreachable = nothing is fetched. Redirects are checked hop by hop (same domain, robots.txt again) |
| ✅ | **Polite and safe**: honest user agent `PCdailydealsBot/1.0 (+<APP_URL>/bot)`, one request per domain every 10 s or slower, 3 MB page limit, 20 s timeout, private networks blocked (same SSRF guard as feeds) |
| ✅ | **Extracts only price, stock and shipping** (plus name, EAN and brand for matching) from JSON-LD, microdata or Open Graph tags, or the admin's selectors. New pages are matched like feed rows; 404/410 marks the offer out of stock; price history, alerts and deals update as with feeds |
| ✅ | **Browser mode** for shops that show prices with JavaScript: optional, needs `npm i playwright && npx playwright install chromium` on the server |
| ✅ | **`/bot`** page: what the bot reads, how to block or slow it, contact |

### Phase 8: SEO and legal pages

| Done | What |
|------|------|
| ✅ | **Sitemaps**: `/sitemap.xml` is an index of `/sitemaps/pages.xml`, `categories.xml` (categories and shops) and one `products-<top category>.xml` per top category (split at 40,000 URLs). Products marked *noindex*, drafts and products whose canonical URL points elsewhere are left out |
| ✅ | **robots.txt**: admin, account, API, sign-in pages, search and compare are disallowed; points to the sitemap |
| ✅ | **Metadata**: canonical tags on every public page, Open Graph and Twitter cards, `en_IN` locale, site icon |
| ✅ | **Share images** made on the fly (`next/og`): product cards with brand, name, shop count and lowest price; category cards; a site card. An image set in the product's SEO tab wins |
| ✅ | **JSON-LD**: Product + AggregateOffer (in stock, or out of stock when nothing is) + BreadcrumbList on products; BreadcrumbList + ItemList on categories; WebSite with search box + Organization on the home page |
| ✅ | **Generated text**: price summary per product (already there), new *prices at a glance* per category (price range, cheapest, main brands, how many are below their 30-day average) |
| ✅ | **Legal pages** (templates, marked for a lawyer's review): privacy (DPDP Act 2023 and 2025 Rules), terms, contact, grievance officer (IT Rules 2021: name, e-mail, 24 h / 15 days), affiliate disclosure (ASCI), how we rank offers, cookies. Company details come from `.env` (`SITE_OPERATOR`, `SITE_ADDRESS`, `CONTACT_EMAIL`, `GRIEVANCE_OFFICER_NAME`, `GRIEVANCE_OFFICER_EMAIL`); the admin dashboard warns while any is empty |
| ✅ | **Cookie consent** banner: *Necessary only* / *Allow optional cookies*, saved for a year, *Cookie settings* in the footer to change it. The site uses only necessary cookies today; `hasOptionalConsent()` is ready for statistics later |
| ✅ | **Disclosures in place**: "We may earn a commission…" next to every offer list and in the footer, "Prices updated X ago" with the price disclaimer, ranking rule linked from category pages and the footer. Offers with the same total are now ordered by shop name, as the ranking page says |

**Note:** the demo shops use `.example` addresses, so "Go to shop" leads to a page that doesn't exist. Real shop
links come from real affiliate feeds, added in Admin → Feeds & sources.

---

## 1. First-time setup

You need **Node.js 24** and **Docker Desktop** (<https://www.docker.com/products/docker-desktop/>).

```bash
npm install                      # also generates the Prisma client
cp .env.example .env             # then edit .env, see below
npm run services:up              # starts Postgres, Redis, Meilisearch, Mailpit in Docker
npm run db:migrate               # creates the tables
npm run db:seed                  # demo data + your admin user
npm run dev                      # http://localhost:3000
```

In `.env`, fill in at least:

| Variable | What to put |
|----------|-------------|
| `AUTH_SECRET` | Output of `openssl rand -base64 33` |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Your admin login (password at least 12 characters) |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | Optional, see [docs/google-sign-in.md](docs/google-sign-in.md) |

Everything else in `.env.example` already matches the Docker services.

### Without Docker

If you already run PostgreSQL locally, point `DATABASE_URL` at it and leave `REDIS_URL` and `SMTP_HOST`
empty:
- Rate limits then use an in-memory store, which is fine for one dev process. Restarting the dev
  server resets it.
- E-mails, such as confirmation and password reset links, are printed in the terminal running
  `npm run dev`.

This is how the current `.env` on this Mac is set up (database `pcdailydeals_dev` on Homebrew Postgres).

**Meilisearch without Docker** (optional, search works without it):

```bash
brew install meilisearch
meilisearch --master-key "<MEILI_MASTER_KEY from .env>" --db-path ~/.meilisearch/pcdailydeals --no-analytics
npm run search:reindex           # in another terminal, once Meilisearch is running
```

Leave `MEILI_URL` empty in `.env` to use only the built-in search.

**E-mails without Docker:** with `SMTP_HOST` empty, every e-mail (confirmation links, price alerts) is printed in
the terminal running `npm run dev`. To see them as real e-mails, `brew install mailpit`, run `mailpit`, set
`SMTP_HOST="localhost"` and `SMTP_PORT=1025`, restart `npm run dev` and open <http://localhost:8025>.

## 2. Commands

| Command | What it does |
|---------|--------------|
| `npm run dev` | Dev server on <http://localhost:3000> |
| `npm run services:up` / `services:down` | Start / stop the Docker services |
| `npm run db:migrate` | Apply schema changes (creates a migration when `schema.prisma` changed). **Restart `npm run dev` afterwards** |
| `npm run db:seed` | Rebuild demo catalogue + update admin. Users are kept. **Restart `npm run dev` afterwards** so cached pages pick up the new data. |
| `npm run db:studio` | Browse the database in the browser |
| `npm run db:reset` | ⚠ Drop everything, re-migrate and re-seed |
| `npm run typecheck` / `npm run lint` | Checks |
| `npm run worker` | Feed import worker + schedules (needs `REDIS_URL`). Run it next to the web app |
| `npm run feeds:import -- <source id or name>` | Run one import from the terminal (no Redis needed). `-- --list` lists sources |
| `npm run deals:compute` | Recompute today's deals (24 h and 7 days) and delete unconfirmed alerts older than 7 days. The worker does this hourly |
| `npm run search:reindex` | Build the Meilisearch index from the database (settings + all published products). Safe at any time |
| `npm run crawler:run -- <source id>` | Run one crawler from the terminal (no Redis needed). Without an id it lists the crawlers |
| `npm run crawler:test-shop` | Fake shop on <http://localhost:4010> for testing the crawler (see section 10) |
| `npm run matching:run` | Match all offers without a product and re-score the review queue (same as *Run matcher*) |
| `npm run db:demo-clicks` | Add ~3,000 simulated clicks (90 days) for the reports page. `-- --clear` removes them. Development only |

Local service UIs: Mailpit inbox <http://localhost:8025> · Meilisearch <http://localhost:7700>.

## 3. How to test phase 1

1. **Home:** <http://localhost:3000> shows the hero with live counts, 6 category tiles and 4 products per
   category with "from ₹…" prices. Some products carry a green **Lowest ever** badge.
2. **Register** at `/register`:
   - Try the password `password`; it is rejected as too common, and your name and e-mail stay filled in.
   - Use a real password. You land on **My account** with "E-mail not confirmed yet".
3. **Confirm your e-mail:** open the link from Mailpit (or from the terminal without SMTP) and press
   **Confirm my e-mail**. The account page now shows *E-mail confirmed*. Opening the same link again
   fails, because links are single-use.
4. **Wrong password:** log out, then log in with a wrong password. You see "Wrong e-mail or password." After
   5 wrong tries in 15 minutes you see "Too many attempts".
5. **Forgot password:** `/forgot-password` shows the same message whether or not the e-mail exists. Use the
   link, set a new password, and log in with it. Any other browser that was logged in as you is now logged
   out.
6. **Account page:** change your name, change your password, use **Log out on all devices**, and delete the
   account (needs your password).
7. **Admin:** log in with `ADMIN_EMAIL` / `ADMIN_PASSWORD` and open `/admin` (or *Admin panel* in the user
   menu). The dashboard shows 50 products, 171 offers and 5 shops. A normal user who opens `/admin` is
   sent back to the home page.
8. **Google:** after the setup in [docs/google-sign-in.md](docs/google-sign-in.md), use **Continue with
   Google** on `/login`.
9. **Category page:** open *GPUs* in the menu. Tick *VRAM → 12 GB*: the list and every count update and the
   URL changes to `/gpu?vram_gb=12`. Add a max price and press Enter, change the sort, remove a filter
   chip. Open the same URL in a new tab and you get the same result.
10. **Product page:** click a product. Check the offers list, hover the chart, switch to *30 days*, open
    *Show as table*, scroll to *Similar products*. Open *Software → Windows 11 Home* to see the
    marketplace warning on cheap keys.
11. **Data:** `npm run db:studio` shows `Product`, `Offer`, `OfferPriceChange` (≈13k rows) and
   `ProductPriceDaily` (≈18k rows).

## 4. How to test phase 2

Run `npm run db:seed` first (adds the 3 empty demo shops), then restart `npm run dev`. Log in as admin.

1. **New category:** *Categories → New category*, name `Power Supplies`, parent *PC Components*, pick an
   icon, create. It appears in the header menu and at `/power-supplies`.
2. **Spec fields:** on its page add `wattage_w` (Number, unit W) and `efficiency` (One of a list, values one per
   line). Try the key `brand` (reserved) or `wattage_w` again (duplicate): both are refused.
3. **Rename:** change the slug to `psu` and save. `/power-supplies?sort=price-asc` now redirects to
   `/psu?sort=price-asc`. Try the slug `admin`: refused.
4. **Brands:** add `DeepCool` with the alias `ASUSTeK`: refused (belongs to ASUS). Use `Deepcool Industries`.
5. **CSV feed:** *Feeds & sources → New source*, name it, shop *Lamington Bits*, preset *Generic CSV*, upload
   `samples/feeds/lamington-bits.csv`. On the next page the preview shows 14 good rows and 1 error
   (“Call for price”). Clear the *Sale price* box and watch row 1 change from ₹56,999 to ₹58,499; put it back
   and **Save field mapping**.
6. **Category mapping:** set *Gift Cards* to *Don't import*, *Power Supply* to *Power Supplies*, save.
7. **Run now:** the imports table updates by itself: 15 rows, 13 new, 1 error, “1 row skipped… 10 offers
   matched to products by EAN”. Open `/gpu/zotac-gaming-geforce-rtx-5070-twin-edge-oc-12gb`: Lamington Bits is
   the cheapest shop at ₹56,999. **Run now** again: 13 unchanged.
8. **Changes:** edit the CSV (change a price, delete a row), upload it in *Settings*, run again: 1 updated,
   1 gone (shown out of stock on the product page), and a new point in the price history.
9. **Duplicates:** create a second source for *Lamington Bits* and upload the same CSV again. The page warns
   that the shop already has a source; the import skips every product as a duplicate (the *Duplicates* column
   lists each row and the source that already has it). Delete that source afterwards.
10. **XML and JSON:** repeat with `samples/feeds/nehru-place-tech.xml` (shop *Nehru Place Tech*, preset
   *Google Merchant Center XML*) and `samples/feeds/licencelane.json` (*LicenceLane*, *Generic JSON*). The
   software keys have no EAN; they wait unmatched for the matching queue (phase 3).
11. **With Redis** (Docker: `npm run services:up`, set `REDIS_URL=redis://localhost:6379`): start
    `npm run worker`, set a source's schedule to *Every hour*; the worker log shows `[schedules] 1 active`.
    **Run now** is then handled by the worker.

## 5. How to test the product editor

Restart `npm run dev` after `npm run db:migrate`. Log in as admin and open **Products**.

1. **List:** search `rtx`, sort by *Price: low → high*, filter by *Graphics Cards* and *Published*.
2. **New product:** *New product*, type a name: the slug follows it. Pick *Graphics Cards*. In *Brand* type a
   new name and choose *Add “…”*. Type the EAN `4006381333931` (valid) and then `4006381333932` (check digit
   wrong: refused). Type the name of an existing product: a yellow box lists it.
3. **Save draft:** the page moves to the product's edit URL and the bar shows *Saved at …*.
4. **Publish without specs:** *Publish* jumps to *Specifications* and marks the required fields. Fill them.
5. **Images:** drop two images on the upload box, drag one to the front or click *Make main*, edit the alt text.
6. **Offers:** *Add offer* twice with two shops and prices; the lowest total updates as you type. Add a third
   offer with the same shop: saving refuses it.
7. **SEO:** type a meta title and watch the Google preview; tick *noindex*: the preview says it is hidden.
8. **Relations:** add a related product, choose *+ New group…* under Variants.
9. **Publish**, then *View on site*: gallery, description, related products. View the page source: with
   *noindex* ticked it has `<meta name="robots" content="noindex, follow">`.
10. **Old links:** change the slug and save. The old URL redirects (308) to the new one.
11. **Leave warning:** change a field and click *Brands* in the sidebar: the browser asks first.
12. **Duplicate:** creates a draft copy with images but without EAN, MPN and offers.
13. **Shops:** edit a shop, enter the GSTIN `bad` (refused), set default shipping. Create a shop with an
    affiliate template without `{url}` (refused), then delete it.

## 6. How to test matching (phase 3)

Run `npm run db:migrate` and restart `npm run dev`. Log in as admin.

1. **Import tricky names:** *Feeds & sources → New source*, shop **PixelPeak Computers**, preset *Generic CSV*,
   upload `samples/feeds/pixelpeak-matching.csv`, *Run now*. The run log says how many offers were matched
   automatically and how many wait for review.
2. **Auto-matches:** *Matching queue → Auto-matched by title*. Corsair, Kingston, Ryzen 9800X3D and the
   Gigabyte card are there. On one, press *Wrong match*: it moves to *No match* and that product is not
   suggested again.
3. **Review:** *Needs review* shows the Zotac card (90 %) with ✓ chips. *This one* links it; the toast says the
   MPN was learned. Tick another offer and *Approve best suggestion for ticked offers*.
4. **Look-alikes:** under *No match*, the ASUS RTX 5070 (not Ti), the MSI 8G, the Samsung 2TB EVO Plus and the
   MacBook 512GB show red ✕ chips that explain why they were not matched.
5. **Create:** on the ASUS RTX 5070, *Create new product*: name, category and brand are filled in. Create it:
   the product editor opens with VRAM 12 and chipset RTX 5070 already set.
6. **Assign / ignore / not this one:** *Assign to a product…* and search; *Ignore offer* on the USB hub (see
   *Ignored → Back to the queue*); the ✕ next to a suggestion removes it for good.
7. **Merge:** *Products → ⋯ → Merge into another…*, pick the product to keep, check the summary, *Merge*.
   The old product URL now redirects to the kept one.
8. **Thresholds:** open *How matching works & thresholds*, set auto-match to 95, *Run matcher*.

## 7. How to test the rest of the admin (phase 6)

1. **Hide an offer:** *Offers*, open one, *Hidden* + a reason, *Save*. It disappears from the product page and
   the lowest price is recalculated. Set it to *Shown* again.
2. **Manual price:** on the same offer, price `1000` lower than now, an end date and a note, *Set price*. The
   product page shows the new price (the list shows it as *Manual price*). *Clear* goes back to the feed price.
3. **Roles:** register a second account and confirm its e-mail (Mailpit). In *Users & roles* make it *Editor*.
   Log in with it: the menu has no Feeds, Shops, Users or Clicks; opening `/admin/users` sends it back to the
   dashboard with a message. Your own role can't be changed; *Log out everywhere* ends the other account's
   sessions.
4. **Reports:** `npm run db:demo-clicks`, then *Clicks & revenue*. Switch between 7 / 30 / 90 days and a shop,
   hover the chart, open *Show as table*, download the CSV. Remove the demo data with
   `npm run db:demo-clicks -- --clear`.

## 8. How to test the storefront (phase 4)

Start Meilisearch and run `npm run search:reindex` first (see *Without Docker*), or test without it: the
built-in search gives the same results.

1. **Autocomplete:** type `rtx 5007` in the header. The RTX 5070 cards appear (typo forgiven). Arrow down,
   Enter opens the product. Try `rtx5070`, `samsng 990`, `laptop` (also suggests the category), an EAN from a
   product's admin page, and `/` on any page to jump into the box.
2. **Search page:** press Enter on `ssd`. Click a category chip, *In stock only*, the sort links and the pages.
   `zzzqqq` shows the empty state. `samsung 990 wireless` shows “these match some of your words”.
3. **Filters by spec** (category page): open *Graphics Cards*, tick a VRAM value, a brand and a price range.
4. **Compare:** click the compare icon (top right of a card) on 2–4 products, or *Compare* on a product page.
   The bar at the bottom lists them; *Compare now*. Try *Only differences*, remove a column with ×, and open
   the same link in a new tab: the bar follows it. A fifth product can't be added.
5. **Shops:** footer → *Shops we compare*, open a shop, filter by category, sort. On a product page, click a
   shop's name in the offers table.
6. **Go to shop:** the button on a product page or in the compare table records the click (see *Clicks &
   revenue*) and opens the shop.
7. **Fallback:** stop Meilisearch and search again: same results; the terminal says once a minute that the
   built-in search is used.

## 9. How to test alerts, deals and saved products (phase 5)

E-mails appear in Mailpit, or in the `npm run dev` terminal when `SMTP_HOST` is empty.

1. **Guest alert:** log out, open a product, *Price alert*. Pick *−5 %*, enter an e-mail, *Set alert*. Open the
   link from the confirmation e-mail and press *Confirm price alert*. A price at or above today's is refused.
2. **Signed-in alert:** log in (confirmed e-mail), *Price alert* on another product: it's on at once (no e-mail
   field). The button now shows *Alert at ₹…*. Press *Save* too.
3. **Trigger it:** as admin, *Offers* → the cheapest offer of that product → *Manual price* below your target.
   The price-drop e-mail arrives straight away; *My account → Price alerts* shows *Sent*. Clear the manual price.
4. **Unsubscribe:** the e-mail's *Stop this alert* link opens a page with *Stop alert* (tick *Stop all* for every
   alert of the address). In Gmail the one-click *Unsubscribe* button does the same.
5. **Account:** *Saved products* lists what you saved; *Price alerts* lets you change the price, *Watch again*
   after a sent alert, or remove it.
6. **Deals:** `npm run deals:compute`, then open *Deals*: switch between *Last 24 hours* and *Last 7 days*, filter
   by category. The demo history gives a few drops; a manual price far below the 30-day average makes a new one
   after `npm run deals:compute`.

Note: a manual price you set for testing also lowers that product's chart point for today (the chart keeps the
lowest price of each day).

## 10. How to test the crawler (phase 7)

The test shop runs on localhost, which is blocked unless you allow private addresses for development.

1. In `.env` set `FEED_ALLOW_PRIVATE_URLS=true` (development only; it also lowers the gap between requests to 1 s)
   and restart `npm run dev`. In a second terminal: `npm run crawler:test-shop`.
2. **Admin → Crawler → 1. Allow domain**: `localhost:4010`, tick *Allow crawling* and the terms tick, save.
   *Check robots.txt now* shows "robots.txt read" and `Crawl-delay 1s`.
3. **Admin → Shops**: add a test shop with website `http://localhost:4010` (or use one and change its website).
4. **Admin → Shop pages**: choose a product (e.g. the Zotac RTX 5070), the test shop, and paste
   `http://localhost:4010/p/zotac-rtx-5070.html`; *Add shop page*. Choosing a shop whose website is another domain is
   refused, and so is a domain that isn't allowed.
5. *Check all prices*. After a few seconds the row shows ₹55,499, *In stock*, "Last checked just now", and the Zotac
   product lists the test shop at that price (no matching queue). Each request in the test shop log carries
   `PCdailydealsBot/1.0 (+…/bot)`.
6. Robots.txt and removed pages: add `http://localhost:4010/private/secret-price.html` (blocked by robots.txt, never
   requested) or `/p/removed-product.html` (HTTP 404) to another product; after a check the row says why.
   *Crawler → 2. Run & results* shows the same run with problems grouped by reason.
7. Clean up: remove the shop pages, the test shop and the domain, set `FEED_ALLOW_PRIVATE_URLS=false`.
   The check lowered today's chart point for the Zotac; `npm run db:seed` resets the demo data.

## 11. How to test SEO and legal pages (phase 8)

1. Open <http://localhost:3000/robots.txt> and <http://localhost:3000/sitemap.xml>; follow a product file such
   as `/sitemaps/products-components.xml`.
2. **noindex**: Admin → Products → a product → SEO → *Hide from search engines* → save. It disappears from the
   product sitemap and its page gets `<meta name="robots" content="noindex, follow">`. Untick it again.
3. **Share image**: open `/gpu/zotac-gaming-geforce-rtx-5070-twin-edge-oc-12gb/opengraph-image` (the exact URL is in
   the page's `og:image` tag).
4. **Rich results**: structured data only validates on a public URL. Before launch, paste a product URL into
   Google's Rich Results Test (search.google.com/test/rich-results); until then, *View source* and check the
   `application/ld+json` blocks, or paste the page source into the test's *Code* tab.
5. **Lighthouse**: Chrome DevTools → Lighthouse → Mobile → SEO + Accessibility on a product page. Test with
   `npm run build && npm start` for real scores (dev mode is slower).
6. **Cookie banner**: in a private window the banner appears; *Necessary only* hides it for a year; *Cookie
   settings* in the footer brings it back.
7. **Legal pages**: footer → Privacy, Terms, Cookies, Affiliate disclosure, How we rank, Grievance officer,
   Contact. Fill in the `SITE_*`, `CONTACT_EMAIL` and `GRIEVANCE_*` values in `.env` (see `.env.example`), restart,
   and the placeholders and the dashboard warning go away. Have a lawyer review the texts before launch.

## 12. Project layout

```
prisma/                schema, migrations, seed (categories.ts, products.ts, shops.ts, index.ts)
src/auth.ts            Auth.js: password + Google providers, session checks
src/auth.config.ts     DB-free part shared with the proxy
src/proxy.ts           guards /admin and /account (Next 16 "proxy" = old middleware)
src/app/(site)/        public site: home, (auth) pages, account
src/app/admin/         admin panel: products, categories, brands, shops, sources (feeds)
src/app/admin/products/_components/  product form: tabs, image upload, rich text, save bar
src/lib/products/      product form schema (shared browser/server), load, save, images, duplicate check
src/lib/storage/       file storage for uploads (local disk now; S3-compatible later)
src/lib/search/        Meilisearch client and product sync
src/app/api/internal/  revalidate hook the worker calls after an import
src/lib/feeds/         importer: readers (CSV/XML/JSON), normalise, import, aggregate, queue, presets
src/lib/crawler/       crawler: robots.txt parser, fetch (SSRF-guarded), extract (JSON-LD/microdata/OG), run
samples/crawler/       fake shop for crawler tests (npm run crawler:test-shop)
src/lib/seo/           JSON-LD, sitemaps, share images
src/lib/site.ts        operator / grievance officer details for the legal pages (from .env)
src/components/legal/  legal page layout, cookie banner
src/worker/            BullMQ worker (npm run worker)
samples/feeds/         fake sample feeds for testing
data/feeds/            uploaded feed files (not in git)
src/lib/auth/          passwords, tokens, validators, e-mails, Google linking, session helpers
src/lib/catalog/       cached catalogue queries, spec formatting
src/lib/email/         SMTP transport + templates
src/lib/rate-limit.ts  Redis (or in-memory) rate limiter
src/components/        ui/, layout/, brand/, product/
```

Demo shops use `.example` domains and invented prices. They are not real businesses.
