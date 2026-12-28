-- Undoes migration 20261228090000_add_entry_void_fields.
-- Deploy the previous API version first, because this version reads these
-- columns. The reason, time and user of voided receipts are lost, so take a
-- backup before running it. Receipts keep the status 'VOID'.
BEGIN;
ALTER TABLE "Entry" DROP CONSTRAINT "Entry_voidedById_fkey";
ALTER TABLE "Entry" DROP COLUMN "voidReason", DROP COLUMN "voidedAt", DROP COLUMN "voidedById";
-- Lets "prisma migrate deploy" apply the migration again later.
DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261228090000_add_entry_void_fields';
COMMIT;
