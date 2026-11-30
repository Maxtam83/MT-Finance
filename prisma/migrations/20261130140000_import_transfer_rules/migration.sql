-- AlterTable
ALTER TABLE "Rule" ADD COLUMN "isTransfer" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN "isTypeLocked" BOOLEAN NOT NULL DEFAULT false;
