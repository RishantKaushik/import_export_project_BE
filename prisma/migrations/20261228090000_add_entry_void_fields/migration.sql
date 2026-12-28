-- Additive only: existing rows and columns are not changed.
-- Rollback: prisma/manual/rollback_add_entry_void_fields.sql

-- AlterTable
ALTER TABLE "Entry" ADD COLUMN     "voidReason" TEXT,
ADD COLUMN     "voidedAt" TIMESTAMP(3),
ADD COLUMN     "voidedById" INTEGER;

-- AddForeignKey
ALTER TABLE "Entry" ADD CONSTRAINT "Entry_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
