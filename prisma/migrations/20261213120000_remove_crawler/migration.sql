-- The crawler was removed. Prices it collected are kept: offers linked to a product move to the
-- "typed in admin" source (editable on the product's Offers tab), with their price history.
-- Then the crawler sources (with their run logs), shop-page links and domain rules are deleted.

-- 1. Make sure the built-in "manual" source exists.
INSERT INTO "Source" ("id", "name", "type", "adapter", "enabled", "updatedAt")
SELECT 'manual-entries', 'Manual entries (admin)', 'MANUAL', 'manual', false, NOW()
WHERE NOT EXISTS (SELECT 1 FROM "Source" WHERE "adapter" = 'manual');

-- 2. Move crawler offers that belong to a product. A fresh externalId keeps (sourceId, externalId) unique.
UPDATE "Offer"
SET "sourceId"   = (SELECT "id" FROM "Source" WHERE "adapter" = 'manual' ORDER BY "createdAt" LIMIT 1),
    "externalId" = 'crawler-' || "id",
    "rowHash"    = NULL
WHERE "productId" IS NOT NULL
  AND "sourceId" IN (SELECT "id" FROM "Source" WHERE "type" = 'CRAWLER');

-- 3. Delete the crawlers. Their run logs and any offers not linked to a product go with them;
--    clicks on those offers stay in the reports (offer link set to empty).
DELETE FROM "Source" WHERE "type" = 'CRAWLER';

-- 4. Crawler-only tables.
DROP TABLE "ProductShopLink";
DROP TABLE "DomainPolicy";
