/*
  Safe migration from single-product Entry
  to multi-product Entry + EntryItem.

  Existing Entry.productId / weightKg / ratePerKg
  are migrated into EntryItem before being removed.
*/

-- ============================================================
-- 1. Drop old Entry -> Product foreign key
-- ============================================================

ALTER TABLE "Entry"
DROP CONSTRAINT IF EXISTS "Entry_productId_fkey";

-- ============================================================
-- 2. Create EntryItem while old Entry columns still exist
-- ============================================================

CREATE TABLE "EntryItem" (
    "id" SERIAL NOT NULL,
    "entryId" INTEGER NOT NULL,
    "productId" INTEGER NOT NULL,
    "weightKg" DECIMAL(12,3) NOT NULL,
    "ratePerKg" DECIMAL(12,2) NOT NULL,
    "totalAmount" DECIMAL(14,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EntryItem_pkey" PRIMARY KEY ("id")
);

-- ============================================================
-- 3. Create EntryItem indexes
-- ============================================================

CREATE INDEX "EntryItem_entryId_idx"
ON "EntryItem"("entryId");

CREATE INDEX "EntryItem_productId_idx"
ON "EntryItem"("productId");

-- ============================================================
-- 4. Migrate existing Entry data into EntryItem
--
-- Existing:
-- Entry.productId
-- Entry.weightKg
-- Entry.ratePerKg
-- Entry.totalAmount
-- ============================================================

INSERT INTO "EntryItem" (
    "entryId",
    "productId",
    "weightKg",
    "ratePerKg",
    "totalAmount",
    "createdAt",
    "updatedAt"
)
SELECT
    "id",
    "productId",
    "weightKg",
    "ratePerKg",
    "totalAmount",
    "createdAt",
    CURRENT_TIMESTAMP
FROM "Entry";

-- ============================================================
-- 5. Add totalWeight to Entry as nullable temporarily
-- ============================================================

ALTER TABLE "Entry"
ADD COLUMN "totalWeight" DECIMAL(12,3);

-- ============================================================
-- 6. Calculate totalWeight for existing entries
-- ============================================================

UPDATE "Entry" e
SET "totalWeight" = (
    SELECT COALESCE(SUM(ei."weightKg"), 0)
    FROM "EntryItem" ei
    WHERE ei."entryId" = e."id"
);

-- ============================================================
-- 7. Make totalWeight required
-- ============================================================

ALTER TABLE "Entry"
ALTER COLUMN "totalWeight" SET NOT NULL;

-- ============================================================
-- 8. Remove old single-product columns
-- ============================================================

DROP INDEX IF EXISTS "Entry_productId_idx";

ALTER TABLE "Entry"
DROP COLUMN "productId",
DROP COLUMN "weightKg",
DROP COLUMN "ratePerKg";

-- ============================================================
-- 9. Make existing optional fields nullable
-- ============================================================

ALTER TABLE "Entry"
ALTER COLUMN "consigneeName" DROP NOT NULL,
ALTER COLUMN "consignorName" DROP NOT NULL,
ALTER COLUMN "fromLocation" DROP NOT NULL,
ALTER COLUMN "toLocation" DROP NOT NULL,
ALTER COLUMN "truckNo" DROP NOT NULL;

-- ============================================================
-- 10. Add EntryItem foreign keys
-- ============================================================

ALTER TABLE "EntryItem"
ADD CONSTRAINT "EntryItem_entryId_fkey"
FOREIGN KEY ("entryId")
REFERENCES "Entry"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;

ALTER TABLE "EntryItem"
ADD CONSTRAINT "EntryItem_productId_fkey"
FOREIGN KEY ("productId")
REFERENCES "Product"("id")
ON DELETE RESTRICT
ON UPDATE CASCADE;
