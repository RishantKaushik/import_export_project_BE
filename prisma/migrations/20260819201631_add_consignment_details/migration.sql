/*
  Warnings:

  - Added the required column `consigneeName` to the `Entry` table without a default value. This is not possible if the table is not empty.
  - Added the required column `consignorName` to the `Entry` table without a default value. This is not possible if the table is not empty.
  - Added the required column `fromLocation` to the `Entry` table without a default value. This is not possible if the table is not empty.
  - Added the required column `toLocation` to the `Entry` table without a default value. This is not possible if the table is not empty.
  - Added the required column `truckNo` to the `Entry` table without a default value. This is not possible if the table is not empty.
  - Added the required column `updatedAt` to the `Entry` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Entry" ADD COLUMN     "consigneeGstNo" TEXT,
ADD COLUMN     "consigneeName" TEXT NOT NULL,
ADD COLUMN     "consignorGstNo" TEXT,
ADD COLUMN     "consignorName" TEXT NOT NULL,
ADD COLUMN     "eWayBillNo" TEXT,
ADD COLUMN     "fromLocation" TEXT NOT NULL,
ADD COLUMN     "toLocation" TEXT NOT NULL,
ADD COLUMN     "truckNo" TEXT NOT NULL,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL;

-- CreateIndex
CREATE INDEX "Entry_truckNo_idx" ON "Entry"("truckNo");

-- CreateIndex
CREATE INDEX "Entry_eWayBillNo_idx" ON "Entry"("eWayBillNo");

-- CreateIndex
CREATE INDEX "Rate_effectiveFrom_idx" ON "Rate"("effectiveFrom");

-- CreateIndex
CREATE INDEX "User_role_idx" ON "User"("role");

-- CreateIndex
CREATE INDEX "User_isActive_idx" ON "User"("isActive");
