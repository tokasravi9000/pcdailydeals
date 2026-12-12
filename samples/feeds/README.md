# Sample feeds (fake data)

Three small feeds for testing the importer. The shops are fake (`.example` domains) and exist
after `npm run db:seed` without any offers, so you can watch the import fill them.

| File | Shop | Format | Preset | Shows |
|---|---|---|---|---|
| `lamington-bits.csv` | Lamington Bits | CSV, comma, Indian price format | Generic CSV | EAN auto-match, sale price, a GTIN-14, a wrong EAN check digit, quantity as stock, a bad price row, a category to skip |
| `nehru-place-tech.xml` | Nehru Place Tech | Google Merchant XML | Google Merchant Center XML | `g:` fields, nested shipping price, CDATA, lakh notation (1,16,990) |
| `licencelane.json` | LicenceLane | JSON, array under `items` | Generic JSON | Digital products without EAN (they wait for the matching queue) |
| `pixelpeak-matching.csv` | PixelPeak Computers | CSV, comma | Generic CSV | The title matcher: no EANs, brand aliases (ASUSTeK, Micro-Star, GIGA-BYTE), an MPN inside the title, look-alikes that must **not** match (5070 vs 5070 Ti, 8G vs 16G, 2TB vs 1TB, 13" 512GB vs 256GB, 9800X3D vs 9700X) and an accessory to ignore |

Upload one in **Admin → Feeds & sources → New source**, pick the shop and preset, check the
preview, then **Run now**. Edit a price in the file, upload it again and run again to see an
update and a price-history entry; delete a row to see it marked out of stock.
