-- One-off repair for receipts edited before the DATA-01 fix: sets the total
-- weight to the sum of the receipt lines.
-- Take a backup first. Undo with repair_receipt_weights.rollback.sql, which needs the "_bak_"
-- table created here. Drop that table once you have checked the result.
BEGIN;
CREATE TABLE "_bak_Entry_totalWeight" AS
  SELECT e.id, e."totalWeight" FROM "Entry" e WHERE e."totalWeight" <>
    (SELECT COALESCE(SUM(i."weightKg"), 0) FROM "EntryItem" i WHERE i."entryId" = e.id);
UPDATE "Entry" e SET "totalWeight" =
    (SELECT COALESCE(SUM(i."weightKg"), 0) FROM "EntryItem" i WHERE i."entryId" = e.id)
  WHERE e.id IN (SELECT id FROM "_bak_Entry_totalWeight");
COMMIT;
