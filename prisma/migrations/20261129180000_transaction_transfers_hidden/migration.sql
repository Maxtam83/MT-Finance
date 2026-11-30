-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN "hiddenAt" DATETIME;
ALTER TABLE "Transaction" ADD COLUMN "transferId" TEXT;

-- CreateIndex
CREATE INDEX "Transaction_transferId_idx" ON "Transaction"("transferId");

