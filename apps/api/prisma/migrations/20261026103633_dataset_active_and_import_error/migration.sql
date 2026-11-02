-- AlterTable
ALTER TABLE "app"."ImportRun" ADD COLUMN     "error" TEXT;

-- AlterTable
ALTER TABLE "app"."User" ADD COLUMN     "activeDatasetId" UUID;

-- CreateIndex
CREATE INDEX "User_activeDatasetId_idx" ON "app"."User"("activeDatasetId");

-- AddForeignKey
ALTER TABLE "app"."User" ADD CONSTRAINT "User_activeDatasetId_fkey" FOREIGN KEY ("activeDatasetId") REFERENCES "app"."Dataset"("id") ON DELETE SET NULL ON UPDATE CASCADE;
