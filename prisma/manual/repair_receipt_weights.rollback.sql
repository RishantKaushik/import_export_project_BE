-- Undoes repair_receipt_weights.sql.
BEGIN;
UPDATE "Entry" e SET "totalWeight" = b."totalWeight" FROM "_bak_Entry_totalWeight" b WHERE b.id = e.id;
DROP TABLE "_bak_Entry_totalWeight";
COMMIT;
