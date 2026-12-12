-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'EDITOR';

-- AlterTable
ALTER TABLE "Offer" ADD COLUMN     "rejectedProductIds" TEXT[] DEFAULT ARRAY[]::TEXT[];
