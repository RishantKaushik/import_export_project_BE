-- One-off repair for products that ended up with several active rates. Keeps
-- the newest one and stops the database from accepting a second.
-- Take a backup first. Undo with one_active_rate_per_product.rollback.sql, which needs the "_bak_"
-- table created here. Drop that table once you have checked the result.
-- Prisma cannot describe this index in schema.prisma, so "prisma migrate dev"
-- may report it as drift on a development database.
BEGIN;
CREATE TABLE "_bak_Rate_active" AS
  SELECT id, "isActive", "effectiveTo" FROM "Rate" r
  WHERE "isActive" AND EXISTS (SELECT 1 FROM "Rate" n
    WHERE n."productId" = r."productId" AND n."isActive" AND n.id > r.id);
UPDATE "Rate" SET "isActive" = false, "effectiveTo" = now() AT TIME ZONE 'utc'
  WHERE id IN (SELECT id FROM "_bak_Rate_active");
CREATE UNIQUE INDEX "Rate_one_active_per_product" ON "Rate"("productId") WHERE "isActive";
COMMIT;
