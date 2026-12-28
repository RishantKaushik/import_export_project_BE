-- Undoes one_active_rate_per_product.sql.
BEGIN;
DROP INDEX "Rate_one_active_per_product";
UPDATE "Rate" r SET "isActive" = b."isActive", "effectiveTo" = b."effectiveTo"
  FROM "_bak_Rate_active" b WHERE b.id = r.id;
DROP TABLE "_bak_Rate_active";
COMMIT;
