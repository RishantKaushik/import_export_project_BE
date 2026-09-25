-- AlterTable
ALTER TABLE "Challan" ALTER COLUMN "truckNo" DROP NOT NULL,
ALTER COLUMN "driverName" DROP NOT NULL,
ALTER COLUMN "fromLocation" DROP NOT NULL,
ALTER COLUMN "toLocation" DROP NOT NULL;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "alternateNo" TEXT,
ADD COLUMN     "retailerEmail" TEXT,
ADD COLUMN     "retailerGstNo" TEXT,
ADD COLUMN     "retailerLegalTerm" TEXT,
ADD COLUMN     "retailerLogoSlogan" TEXT,
ADD COLUMN     "retailerLogoUrl" TEXT,
ADD COLUMN     "retailerMobileNo" TEXT,
ADD COLUMN     "retailerOfficeAddress" TEXT,
ADD COLUMN     "retailerQuote" TEXT,
ADD COLUMN     "retailerShopName" TEXT;
