-- CreateTable
CREATE TABLE "ProductShopLink" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "urlKey" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductShopLink_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProductShopLink_shopId_urlKey_key" ON "ProductShopLink"("shopId", "urlKey");

-- CreateIndex
CREATE UNIQUE INDEX "ProductShopLink_productId_shopId_key" ON "ProductShopLink"("productId", "shopId");

-- AddForeignKey
ALTER TABLE "ProductShopLink" ADD CONSTRAINT "ProductShopLink_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductShopLink" ADD CONSTRAINT "ProductShopLink_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;
