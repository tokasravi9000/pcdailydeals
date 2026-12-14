# Flipkart Affiliate API import

Puts Flipkart prices on PCdailydeals products through the official Flipkart Affiliate API. It uses the
same import pipeline as the CSV/XML/JSON feeds: every run is a *SourceRun* in Admin → Feeds & sources,
offers get price history, unsure matches wait in the Matching queue, and deals update.

## How it works

The source has two modes (Admin → Feeds & sources → Flipkart Affiliate API → Settings):

**Your products** (default, recommended)

1. For every product of the site (published or draft) that has no Flipkart offer yet, the run **searches
   Flipkart by the product name** and saves the top results (3 by default) as Flipkart offers.
2. The matcher compares them with the catalogue. Clear matches are linked automatically; likely ones wait in
   **Admin → Matching queue** for one click. Flipkart's search also returns similar products (a search for
   "Ryzen 5 8500G" returns other Ryzens and mice with "8500 DPI"): those simply stay unmatched.
3. Every later run **refreshes each linked offer exactly by its Flipkart ID** (Product API): price, stock,
   shipping. Products Flipkart no longer has are marked out of stock.

4. **Search terms** (Settings → *Search terms to find new products*, one per line, e.g. `ryzen 7 processor`,
   `1tb nvme ssd`) discover products the site doesn't list yet: up to 10 Flipkart products per term, every
   run. Known products are matched as usual; new ones wait in **Matching queue → No match** (filter by the
   Flipkart source), where *Create product* adds them to the catalogue. Flipkart's search adds the odd
   unrelated item: ignore it. This is the way to explore a category while the category feeds don't work.

You can also link a product directly: on the source page, *Link a product to its Flipkart page* → choose the
product → paste the Flipkart link (it contains `pid=…`) → *Link*.

**Whole categories**

Reads every product of the chosen categories from Flipkart's product feeds (500 per page, following
`nextUrl`), like a normal feed: offers missing from a complete run are marked out of stock. Flipkart serves
these feeds to few accounts: on 13 Dec 2026 ours answered **HTTP 500** for every category, and the delta
feed answered "Invalid category". The run then fails with a clear message; switch back to *Your products*.

### Details

| | |
|---|---|
| Price | `flipkartSpecialPrice` (what the buyer pays), else `flipkartSellingPrice`; stored in paise like every price |
| MRP | not stored (Flipkart's MRP is often inflated) |
| Buy link | Flipkart's `productUrl` unchanged (it already carries your affiliate ID) in *affiliateUrl*; the clean product page in *url* |
| Offer ID | the Flipkart product ID (FSN), which the matcher also uses |
| Hand-typed offers | a product that already has a hand-typed Flipkart offer is skipped; delete that offer to let the API take over |
| Rate limit | at most 5 requests a second (Flipkart allows 20), 30 s timeout, 3 retries with backoff on 429 and 5xx |
| Token | sent only as a request header; never logged, never stored in the database or in test fixtures |

## Setup

1. Get your **affiliate ID** (tracking ID, the `affid` in your links) and **API token** from
   affiliate.flipkart.com → API.
2. **Admin → Feeds & sources → Add Flipkart (API)**. This creates the source and, if missing, the shop
   *Flipkart*.
3. On the Flipkart source page, under **API keys**, type the affiliate ID and token and press
   **Check and save keys**. The keys are tested with one search, stored encrypted in the database
   (`Setting` key `flipkart.credentials`, AES-256-GCM with a key derived from `AUTH_SECRET`) and used
   from the next run, no restart needed. To change them later, do the same again; an empty token field
   keeps the saved token. The token is never shown again.
4. Press **Run now**.

Alternatively, put the keys in `.env` (never commit this file; it is in `.gitignore`) and restart:

```env
FK_AFFILIATE_ID="yourid"
FK_AFFILIATE_TOKEN="your-token"
```

The older names `AFFILIATE_TRACKING_ID` and `AFFILIATE_TOKEN` work too. Keys saved in the admin take
priority over `.env`; *Remove saved keys* falls back to `.env`. If `AUTH_SECRET` changes, saved keys can't
be decrypted any more: the page says so, and they have to be typed in again.

## Commands

```bash
npm run flipkart:categories                          # categories your account can read (★ = PC related)
npm run flipkart:import -- --limit 20 --dry-run      # your products: fetch + map + print, writes nothing
npm run flipkart:import -- --limit 20                # same, saved (creates the source if missing)
npm run flipkart:import                              # a full run, as "Run now" does
npm run flipkart:import -- --category laptops --limit 50 --dry-run   # whole-category feed
npm run flipkart:import -- --category laptops,tablets --delta        # changed products only
npm run flipkart:import -- --limit 5 --dry-run --save-fixture tests/fixtures/flipkart/new.json
npm test                                             # unit tests on saved responses, no API calls
```

`--limit N` stops after N products; a limited run never marks offers out of stock. `--save-fixture` saves the
raw responses with your affiliate ID and the feed signatures removed.

## Scheduling on the server

**With Redis and the worker** (recommended): on the source page choose a *Schedule* (e.g. *Twice a day*) and
keep *Scheduled runs on* ticked. The worker (`npm run worker`) runs it; times are India time.

**Without the worker**, use cron on the VPS (runs as the app user, from the project folder):

```cron
# Flipkart prices at 06:15 and 18:15
15 6,18 * * * cd /var/www/pcdailydeals && /usr/bin/npm run -s flipkart:import >> /var/log/pcdailydeals-flipkart.log 2>&1
```

A run of 50 products takes about 15–20 seconds (one request per product, five a second).

## Files

| | |
|---|---|
| `src/lib/sources/flipkart/credentials.ts` | API keys: saved in the admin (encrypted, `src/lib/secrets.ts`), else `.env` |
| `src/lib/sources/flipkart/client.ts` | API client: listing, feed pages, search, product by ID; throttling, retries, Zod validation |
| `src/lib/sources/flipkart/map.ts` | Flipkart product → offer |
| `src/lib/sources/flipkart/import.ts` | modes, Flipkart shop/source, "link a product" |
| `src/lib/feeds/sink.ts` | the shared import pipeline (also used by CSV/XML/JSON feeds) |
| `src/lib/sources/run.ts` | runs any source by its type (worker, *Run now*, scripts) |
| `src/app/admin/sources/flipkart-*.tsx` | admin page, link form, actions |
| `scripts/flipkart-categories.ts`, `scripts/import-flipkart.ts` | command line |
| `tests/flipkart/*`, `tests/fixtures/flipkart/*` | tests and real responses (affiliate ID replaced) |
