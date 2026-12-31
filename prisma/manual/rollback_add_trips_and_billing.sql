-- Undoes migration 20261228140000_add_trips_and_billing.
-- Deploy the previous API version first. This deletes all trips, vehicles,
-- drivers, customers, invoices and payments, so take a backup before
-- running it.
BEGIN;
ALTER TABLE "Entry" DROP CONSTRAINT "Entry_tripId_fkey", DROP CONSTRAINT "Entry_invoiceId_fkey";
ALTER TABLE "Entry" DROP COLUMN "tripId", DROP COLUMN "invoiceId", DROP COLUMN "paymentType";
UPDATE "Entry" SET "orderStatus" = 'PENDING' WHERE "orderStatus" IN ('DISPATCHED', 'DELIVERED');
DROP TABLE "Payment", "InvoiceItem", "Invoice", "Customer", "Trip", "Driver", "Vehicle", "DocumentCounter";
DROP TYPE "PaymentType", "VehicleOwnership", "TripStatus", "TaxType", "InvoiceStatus", "PaymentMethod";
-- Lets "prisma migrate deploy" apply the migration again later.
DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261228140000_add_trips_and_billing';
COMMIT;
