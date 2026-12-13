# PCdailydeals — user guide

A tour of every page and feature, with screenshots. Part 1 is the public site, part 2 is *My account*, and part 3 is
the admin panel.

Screenshots were taken on 9 December 2026 from the local development server with the demo data (`npm run db:seed`).
The demo shops, prices and click numbers are made up. Shop addresses end in `.example`.

**Contents**

- [Part 1 — Public site](#part-1--public-site)
  - [Home](#home) · [Category pages and filters](#category-pages-and-filters) · [Product page](#product-page) ·
    [Price alerts](#price-alerts) · [Search](#search) · [Compare](#compare) · [Shops](#shops) ·
    [Price drops (deals)](#price-drops-deals) · [Sign-in pages](#sign-in-pages) · [Cookie banner](#cookie-banner) ·
    [Legal and info pages](#legal-and-info-pages) · [Footer](#footer) · [Dark mode](#dark-mode) · [Phones](#phones)
- [Part 2 — My account](#part-2--my-account)
- [Part 3 — Admin panel](#part-3--admin-panel)
  - [Dashboard](#dashboard) · [Products](#products) · [Matching queue](#matching-queue) · [Offers](#offers) ·
    [Categories](#categories) · [Brands](#brands) · [Feeds & sources](#feeds--sources) · [Crawler](#crawler) ·
    [Shops (admin)](#shops-admin) · [Users & roles](#users--roles) · [Clicks & revenue](#clicks--revenue)
- [Part 4 — Behind the scenes](#part-4--behind-the-scenes)

---

## Part 1 — Public site

### Home

`/` — The entry point. It has:

- a search box;
- shortcuts to each category;
- **Price drops**: today's real price drops, filled up with this week's;
- one row of products per category, each with *View all*;
- a box inviting visitors to set a price alert.

The header holds the search box (press <kbd>/</kbd> to jump into it), the category menu, *Deals*, and *Log in* /
*Sign up*.

![Home page](screenshots/site-home.png)

<details><summary>Whole home page</summary>

![Home page, full length](screenshots/site-home-full.png)

</details>

### Category pages and filters

`/gpu`, `/cpu`, `/laptops` … — Every product in a category with its lowest price.

- **Filters** (left column): *In stock only*, a price range in ₹ (including shipping), brand, and the category's own
  spec filters (e.g. chipset, VRAM, memory type). The admin sets these up per category; see
  [Categories](#categories). Each option shows how many products match.
- **Sort**: most shops, price low → high, price high → low, biggest price drop, newest.
- **Active filters** appear as chips above the results. Click a chip to remove it.
- Every filter is part of the URL, so a filtered list can be bookmarked or shared.

![Category page](screenshots/site-category.png)

With filters applied (in stock, ASUS, cheapest first):

![Category page with filters](screenshots/site-category-filtered.png)

A top-level group such as *PC Components* (`/components`) lists its categories as chips and shows all their
products:

![Category group](screenshots/site-category-group.png)

At the bottom of every category, **"prices at a glance"** is written automatically from today's prices. It gives
the price range, the cheapest product, the main brands, and how many products are below their 30-day average. It
helps readers and search engines.

![Generated category summary](screenshots/site-category-summary.png)

### Product page

`/gpu/zotac-gaming-geforce-rtx-5070-twin-edge-oc-12gb` — Everything about one product.

**Top section:**

- brand, name, short description and key specs;
- the lowest price and the shop that has it;
- badges such as *Lowest price in a year* or *x % below 90-day average*;
- *Go to <shop>*, and *Compare N offers*;
- *Save*, *Price alert* and *Add to compare*;
- "Prices updated X ago", with a note that shop prices can change.

![Product page](screenshots/site-product.png)

**Compare prices:** every shop's offer, sorted by the published rule: in stock first, then total price (including GST
and shipping), then shop name. Each row shows the shop rating, seller type, shipping, stock and delivery time.
*Go to shop* records the click and opens the shop through its affiliate link. The commission notice sits right under
the list.

![Offers list](screenshots/site-product-offers.png)

**Price history:** the lowest in-stock price per day for 30 / 90 / 365 days. Hover for the exact price; *Show as
table* gives the same data as a table. Next to the chart is a written **price summary**: today's price compared with
the 90-day average and the year's lowest.

![Price history](screenshots/site-product-history.png)

**Specifications**, grouped as set in the category's spec template. Below them come hand-picked *Compatible with* and
*You may also like* products, *Similar products* and *More from <brand>*.

![Specifications](screenshots/site-product-specs.png)

### Price alerts

*Price alert* on a product page opens this dialog. Type the price you want, or use a quick pick (−5 %, −10 %, −15 %,
or the lowest price ever).

- **Guests** also enter an e-mail address. They get a confirmation link and must press *Confirm* on the page that
  opens (double opt-in).
- **Signed-in users** with a confirmed e-mail: the alert starts at once.

When the lowest in-stock price reaches the target, one e-mail is sent. Every alert e-mail has an unsubscribe link,
and Gmail's one-click *Unsubscribe* works too.

![Price alert dialog (guest)](screenshots/site-product-alert-dialog.png)

### Search

**Autocomplete:** suggestions appear while typing, with products (image, price) and categories. Use the arrow keys
and Enter, or click. *See all results* opens the results page.

![Search suggestions](screenshots/site-search-autocomplete.png)

**Results page** `/search?q=…`: category chips, *In stock only* and sorting.

![Search results](screenshots/site-search-results.png)

**Typing mistakes are forgiven**: "rtx 5007" still finds the RTX 5070. When exact matches exist, typo matches are
left out, so "rtx 5070" doesn't also list the 5060 and 5080.

![Search with a typo](screenshots/site-search-typo.png)

### Compare

Click *Add to compare* on product cards or product pages (2–4 products). A bar at the bottom of the screen collects
them; *Compare now* opens the table.

![Compare bar](screenshots/site-compare-bar.png)

`/compare?ids=…`: images, lowest prices (the cheapest is marked) and every spec side by side. *Only differences*
hides the rows that are the same. The list is stored only in your browser.

![Compare products](screenshots/site-compare.png)

### Shops

`/shops`: every shop compared on the site, with rating, type (retailer, marketplace, local shop), city and number of
offers.

![Shops](screenshots/site-shops.png)

`/shops/<shop>`: one shop's details and the products it sells, cheapest first.

![Shop page](screenshots/site-shop.png)

### Price drops (deals)

`/deals` lists products that really got cheaper, in two periods: *Last 24 hours* and *Last 7 days*. You can filter by
category. A product only counts when the drop is at least 3 % **and** ₹100, and the new price is also below its
30-day average. A price that only returns to normal after going up does not count. The list is recalculated after
every feed import and every hour.

![Price drops](screenshots/site-deals.png)

### Sign-in pages

Register with an e-mail address and password, or use *Continue with Google* (this button only shows when Google
sign-in is set up). New accounts get a confirmation e-mail. *Forgot password* sends a reset link valid for one hour.

| Log in | Register | Forgot password |
|---|---|---|
| ![Log in](screenshots/auth-login.png) | ![Register](screenshots/auth-register.png) | ![Forgot password](screenshots/auth-forgot.png) |

### Cookie banner

Shown on the first visit. *Necessary only* or *Allow optional cookies*; the choice is kept for a year. Today the site
uses only necessary cookies (sign-in, security, this choice). *Cookie settings* in the footer opens the banner again.

![Cookie banner](screenshots/site-cookie-banner.png)

### Legal and info pages

All of them are linked in the footer. Company and grievance officer details come from `.env` (`SITE_OPERATOR`,
`SITE_ADDRESS`, `CONTACT_EMAIL`, `GRIEVANCE_OFFICER_NAME`, `GRIEVANCE_OFFICER_EMAIL`). In these screenshots they
are not set yet, so the pages show placeholders in brackets.

The legal texts are **templates** (each one says so in a yellow note) and must be reviewed by a lawyer before launch.

| Page | What it covers |
|---|---|
| `/privacy` | Data collected and why, retention, rights under the DPDP Act 2023 / DPDP Rules 2025 |
| `/terms` | Terms of use, price disclaimer, liability, acceptable use |
| `/grievance` | Grievance officer (IT Rules 2021): name, e-mail, 24 h acknowledgement, 15-day resolution |
| `/affiliate-disclosure` | How the site earns money (ASCI); commission never changes the ranking |
| `/how-we-rank` | The exact sorting rule for offers, category pages, search and deals |
| `/cookies` | Every cookie and browser-storage key, with a *Cookie settings* button |
| `/contact` | Addresses for questions, wrong prices, shops and complaints |
| `/bot` | What our price checker (PCdailydealsBot) reads and how shops can block or slow it |

| | |
|---|---|
| ![Privacy](screenshots/legal-privacy.png) | ![Terms](screenshots/legal-terms.png) |
| ![Grievance](screenshots/legal-grievance.png) | ![Affiliate disclosure](screenshots/legal-affiliate-disclosure.png) |
| ![How we rank](screenshots/legal-how-we-rank.png) | ![Cookies](screenshots/legal-cookies.png) |
| ![Contact](screenshots/legal-contact.png) | ![Bot](screenshots/legal-bot.png) |

### Footer

Category links, the affiliate disclosure and price note (both on every page), and links to all legal pages and
*Cookie settings*.

![Footer](screenshots/site-footer.png)

### Dark mode

The site follows the device's light or dark setting automatically.

| | |
|---|---|
| ![Home, dark](screenshots/dark-home.png) | ![Product, dark](screenshots/dark-product.png) |

### Phones

On phones the search box moves to its own row under the logo, and the filters fold into a *Filters* button.

| Home | Category | Filters open | Product |
|---|---|---|---|
| ![Mobile home](screenshots/mobile-home.png) | ![Mobile category](screenshots/mobile-category.png) | ![Mobile filters](screenshots/mobile-filters.png) | ![Mobile product](screenshots/mobile-product.png) |

---

## Part 2 — My account

Shown after signing in (the name menu at the top right → *My account*).

**Profile** `/account`:

- change your name and password;
- *Log out everywhere* (ends every other session);
- *Delete account*, which also deletes your alerts and saved products.

![Account](screenshots/account-profile.png)

**Price alerts** `/account/alerts`:

- every alert with today's price and its status (*Watching*, *Confirm by e-mail*, *Sent*, *Stopped*);
- change the target price;
- *Watch again* after an alert was sent;
- remove an alert.

Alerts you set as a guest appear here once the same e-mail address is confirmed.

![My price alerts](screenshots/account-alerts.png)

Signed-in users set alerts without typing an e-mail address:

![Price alert dialog, signed in](screenshots/account-alert-dialog-signed-in.png)

**Saved products** `/account/saved`: products you pressed *Save* on, with their current price and a *lowest ever*
badge.

![Saved products](screenshots/account-saved.png)

---

## Part 3 — Admin panel

`/admin` is open to users with the **Admin** or **Editor** role.

- **Editors** manage the catalogue: products, matching, offers, categories and brands.
- **Admins** also manage feeds, the crawler, shops, users and reports. Menu items marked *(admin)* below are hidden
  from editors.

Every change is written to an audit log.

### Dashboard

Counts with links:

- offers waiting for review;
- products, offers and hidden offers;
- price changes in the last 24 hours;
- categories;
- *(admin)* clicks in the last 7 days, shops and users.

A yellow banner warns while the legal settings in `.env` are empty.

![Dashboard](screenshots/admin-dashboard.png)

### Products

**List**: search by name, slug, EAN or MPN; filter by category, brand and status (draft / published / archived);
sort; see offers and the lowest price. *New product* opens an empty form.

![Products](screenshots/admin-products.png)

**Editing a product** is split into tabs. A bar at the bottom saves, warns about unsaved changes, and offers
*Duplicate* and *View on site*.

- **Basic info**: name, URL slug (changing it keeps old links working with a redirect), category, brand, EAN, MPN,
  model, descriptions (rich text) and status.

  ![Product: basic info](screenshots/admin-product-edit.png)

- **Specifications**: the fields of the category's spec template, such as chipset, VRAM and boost clock.

  ![Product: specifications](screenshots/admin-product-edit-specs.png)

- **Images**: upload (drag and drop), reorder, and set the alt text. Images are resized and converted to WebP
  automatically. JPG/JPEG, PNG, WebP, AVIF and GIF work, at least 200 × 200 px and up to 10 MB. The file's content counts,
  not its name: an iPhone HEIC photo renamed to .jpeg is refused with a message saying how to export it as JPG.

  ![Product: images](screenshots/admin-product-edit-images.png)

- **Offers**: every shop offer for the product. You can add an offer by hand, or open an offer to hide it or set a
  manual price.

  ![Product: offers](screenshots/admin-product-edit-offers.png)

- **SEO**:
  - meta title and description, with a Google preview;
  - canonical URL;
  - share image (leave it empty to use the generated card);
  - *Hide from search engines (noindex)*, which also removes the product from the sitemap.

  ![Product: SEO](screenshots/admin-product-edit-seo.png)

- **Relations**: *Compatible with*, *You may also like*, and variant groups (e.g. the 1 TB / 2 TB / 4 TB versions,
  shown as buttons on the product page).

  ![Product: relations](screenshots/admin-product-edit-relations.png)

New product:

![New product](screenshots/admin-product-new.png)

### Matching queue

Feed and crawler offers the matcher could not link to a product with certainty.

- Each offer shows ranked **suggestions** with a score and the reasons behind it: brand matches; cores, VRAM or model
  number agree or conflict.
- **This one** links the offer to a suggestion. **Assign to a product…** searches all products. **Create new
  product** makes a product from the offer. **Ignore offer** keeps it off the site.
- Tick several offers and press **Approve best suggestion for ticked offers** to approve them in one go.
- Tabs: *Needs review*, *No match*, *Auto-matched by title* (to double-check) and *Ignored*.
- **Run matcher** re-scores everything. **Merge products** joins two duplicate products: offers, history and alerts
  move to the product you keep, and the old URL redirects to it.

![Matching queue](screenshots/admin-matching.png)

<details><summary>Whole queue</summary>

![Matching queue, full](screenshots/admin-matching-detail.png)

</details>

### Offers

**List**: every offer from every source. Search, filter by shop and by state (hidden, price override, not linked to a
product, out of stock), and sort by price change, last seen or price.

![Offers](screenshots/admin-offers.png)

**Offer page**:

- **Details**: feed price, shipping, the total used for sorting, stock, identifiers, first and last seen, and clicks.
- **Product**: which product the offer is linked to.
- **Visibility**: *Hidden* takes the offer off the site at once.
- **Manual price**: overrides the feed price until a date you choose, e.g. when a feed lags behind a sale. Feed
  imports don't change it.

Underneath is the offer's own price history.

![Offer detail](screenshots/admin-offer-detail.png)

### Categories

**Tree**: groups → categories → sub-categories, with product counts and an *Active* / *Off* badge. Move categories up
or down with the arrows; add one with *New category*.

![Categories](screenshots/admin-categories.png)

**Category page**:

- **Details**: name, short name for menus, URL slug (renaming keeps old links working), parent, icon, intro text,
  SEO fields, and the switches *Active*, *Show in menu* and *Digital products*.
- **Spec fields**: the template for the category's products.
  - Each field has a key, label, group (section on the product page), type (number with unit, one or several values
    from a list, yes/no, text) and order.
  - **Filter** makes it a filter on the category page.
  - **Variant key** keeps e.g. 8 GB and 16 GB versions apart when matching offers.
  - **On cards** shows it on product cards.
  - **Required** makes it mandatory on products.
- **Delete category**: only empty categories can be deleted. Switch others off with *Active* instead.

![Category page](screenshots/admin-category-edit-full.png)

New category:

![New category](screenshots/admin-category-new.png)

### Brands

Brand list with product counts. On each brand you can set a name, slug, logo and **aliases**: other spellings the
matcher should accept, e.g. "Gigabyte" = "GIGA-BYTE", "AORUS".

| | |
|---|---|
| ![Brands](screenshots/admin-brands.png) | ![Brand](screenshots/admin-brand-edit.png) |

### Feeds & sources

*(admin)* Product feeds from shops and affiliate networks (CSV, XML, JSON). The list shows each feed's shop,
schedule, last run and number of offers. The seed demo data and offers typed in by hand appear here as built-in
sources.

![Feeds & sources](screenshots/admin-sources.png)

**New source**:

- Pick a **preset** for common Indian networks and formats; it fills in the format and field mapping.
- Choose the shop, or *Several shops* for multi-merchant feeds with a shop column.
- Upload a file, or give a URL. API keys go in `.env` and are referenced as `{env:NAME}`.
- **Download template** (under the file box) gives a starter file for the chosen format — CSV, JSON or Google Merchant XML — with example rows and every column we read. Its columns match a preset exactly (Generic CSV, Generic JSON, Google Merchant); if another preset is selected, click **(use it)** to switch.
- Set a schedule (needs Redis and the worker).

![New source](screenshots/admin-source-new.png)

**Source page**:

- **Run now** imports the feed. Without Redis it runs inside the web server.
- **Import log**: rows read, new, updated, unchanged, duplicates, errors (with row numbers) and *gone* (offers no
  longer in the feed, now shown as out of stock).

![Source page](screenshots/admin-source-detail.png)

**Preview & field mapping**:

- Choose which feed column fills each field (title, price, URL, EAN, stock, shipping…).
- The preview table below shows the result live, including rows that would fail.
- **Category mapping** maps the feed's own category names to our categories, or skips them.

![Field mapping](screenshots/admin-source-mapping.png)

### Shop pages

*(admin)* The easiest way to keep prices up to date when shops have no feed: link each product to its page at
every shop, in one place, and check all prices with one button.

1. **Shop pages** in the sidebar (or **Shop pages** at the top of a product's edit page).
2. *Add a shop page*: choose the product, the shop, and paste the product's page address at that shop. The product
   stays chosen, so you can add its other shops one after another.
3. **Check all prices** reads every linked page; **Check now** on a product reads only that product's pages.
   Pages of one shop are read about 10 seconds apart; different shops are read at the same time.
4. *Check automatically* sets one schedule for all shop pages (needs Redis and the worker).

Each row shows the price, stock and when it was last checked, or the reason the last check failed. Rules:

- The page must be on the shop's own website, and that website must be allowed in *Crawler → 1. Allow domain*.
- One page per product per shop, and a page belongs to one product.
- Linked pages go **straight onto their product**: no matching queue.
- If another crawler of that shop already reads the page, the page (with its price history) moves to Shop pages,
  and that crawler stops reading it.
- *Remove* hides the shop's price on the product; its price history and clicks are kept.

Behind the scenes every shop gets one automatic crawler, *Shop pages — Shop name*. Its runs and problems are in
*Crawler → 2. Run & results*.

### Crawler

*(admin)* Settings and logs behind **Shop pages**. The crawler reads **only price, stock and shipping** from shop
product pages. It identifies itself honestly as `PCdailydealsBot/1.0 (+…/bot)`, obeys robots.txt, and makes at most
one request per domain every 10 seconds. Product pages are added on **Shop pages**, not here.

The page has two steps:

**1. Allow domain** (once per shop):

- A website is never visited until an admin adds its domain here and switches *Allow crawling* on. Type it exactly
  as in the page addresses, e.g. `www.amazon.in`.
- Switching it on requires confirming that the shop's terms were checked.
- Per domain you set the seconds between requests (at least 10) and the pages per run.
- *Check robots.txt now* reads the file again and shows what it allows for our bot.

![Crawler](screenshots/admin-crawler.png)

![Allowed domain, opened](screenshots/admin-crawler-domain.png)

**2. Run & results**: pick a crawler to see its runs. Every shop with shop pages has one automatic crawler,
*Shop pages — Shop name*. *Run now* reads all its pages (on Shop pages, *Check all prices* does the same for every
shop at once). A run's *Details* group the problems by reason with the fix, for example:

- *blocked by robots.txt*: the page was never requested;
- *gone (HTTP 404/410)*: the shop removed the page, so the offer is shown as out of stock;
- *price not found*: the page has no product data the crawler can read.

![Crawler page](screenshots/admin-crawler-detail-full.png)

**What changed in a run**: in a run's *Details*, click *See what changed* (for feeds: *What changed →* under each
import). The page lists every offer the run changed, with old → new price (price + shipping), stock, the
difference in ₹ and %, and links to the product and the shop page. Tiles at the top filter by *price drops*,
*price rises*, *now out of stock*, *back in stock*, *stock changed*, *shipping changed* and *new offers*. Offers
whose price, stock and shipping stayed the same but whose name, EAN or part number changed are only counted
("updated with other details only").

**Older crawlers**: crawlers created before Shop pages still run and can be changed or deleted with *Settings* next
to the crawler picker. Their pages are matched like feed rows (unsure ones wait in the matching queue). To move a
page over, add it on Shop pages: the page and its price history move, and a crawler left without pages is
switched off. The automatic *Shop pages* crawlers can't be edited or deleted there; change their pages on Shop pages.

### Shops (admin)

*(admin)* Shop list with shipping defaults, affiliate set-up, offers and feeds.

![Shops](screenshots/admin-shops.png)

**Shop page**:

- name, slug, website, logo;
- type (retailer / marketplace / local shop) and digital seller type (e.g. authorised reseller, shown on software
  keys);
- city, GSTIN, description;
- **default shipping** and *free shipping from* (used when a feed has no shipping cost);
- **affiliate link template**, plus **commission %** and **conversion rate %** (used for the revenue estimate).
  The template has two styles:
  - *affiliate networks* (Cuelinks, EarnKaro): the network's link with `{url}` where the product link goes, e.g.
    `https://linksredirect.com/?cid=123&source=linkkit&url={url}`;
  - *Amazon and Flipkart*: `{url}?tag=yourtag-21` (Amazon) or `{url}?affid=yourid` (Flipkart). The tag is added to
    each product link, replacing any tag the link already had.

  Leave it empty to send buyers to the plain product link (no commission);
- rating and its source;
- *Active*: inactive shops disappear from the site.

![Shop page](screenshots/admin-shop-edit.png)

![New shop](screenshots/admin-shop-new.png)

### Users & roles

*(admin)* Search users, filter by role, sort; the list shows sign-in method, alerts, saved products, join date and
last login. On a user's page you can change the role (User / Editor / Admin), log them out everywhere, or delete the
account. The last admin cannot be removed.

| | |
|---|---|
| ![Users](screenshots/admin-users.png) | ![User](screenshots/admin-user-detail.png) |

### Clicks & revenue

*(admin)* Clicks on *Go to shop* for the chosen period:

- **Shop clicks** (bot clicks are counted separately and left out);
- **visitors** (unique per day, added up);
- **average order value** (the offer total at the click);
- **estimated revenue** = order value × the shop's conversion rate × its commission %. Both rates are set on the
  shop's admin page. A notice lists shops without rates;
- clicks per day, a per-shop table, and top products.

The export button downloads the clicks as CSV. Visitors are counted with a hash that changes daily, and no IP
addresses are stored. Check real earnings in the affiliate networks.

![Clicks & revenue](screenshots/admin-reports-full.png)

---

## Part 4 — Behind the scenes

These parts have no page of their own but affect what visitors see.

| What | Where / how |
|---|---|
| **Feed imports and crawls on a schedule** | `npm run worker` (needs `REDIS_URL`); schedules use India time |
| **Price history** | One point per product per day: the lowest in-stock total |
| **Price alerts** | Checked after every price change; e-mails via SMTP (or printed in the dev log) |
| **Deals** | Recalculated after imports and hourly (`npm run deals:compute`) |
| **Search index** | Meilisearch, kept in sync on every change. Without Meilisearch, a built-in typo-tolerant search is used |
| **Click tracking** | `/api/go/<offer>` records the click, then redirects to the shop's affiliate link |
| **Sitemaps** | `/sitemap.xml` → pages, categories + shops, products per top category. Noindex products are left out |
| **robots.txt** | `/robots.txt` keeps admin, account, API, sign-in, search and compare pages out of search engines |
| **Share images** | Generated per product and category (`…/opengraph-image`) |
| **Structured data** | Product + AggregateOffer + BreadcrumbList on products; BreadcrumbList + ItemList on categories; WebSite + Organization on the home page |

Example of a generated share image (as it appears when a product link is posted on WhatsApp, X, LinkedIn …):

![Share image](screenshots/og-product.png)

For setup, commands and step-by-step tests, see the [README](../README.md).
