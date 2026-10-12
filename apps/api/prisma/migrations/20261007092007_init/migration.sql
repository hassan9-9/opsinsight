-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "app";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "sandbox";

-- CreateEnum
CREATE TYPE "app"."UserRole" AS ENUM ('ADMIN', 'VIEWER');

-- CreateEnum
CREATE TYPE "app"."DatasetSource" AS ENUM ('SEED', 'CSV', 'EIH');

-- CreateEnum
CREATE TYPE "app"."DatasetStatus" AS ENUM ('IMPORTING', 'READY', 'FAILED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "app"."ImportRunStatus" AS ENUM ('RUNNING', 'SUCCEEDED', 'FAILED');

-- CreateEnum
CREATE TYPE "app"."ImportFileType" AS ENUM ('PRODUCTS', 'STORES', 'SALES', 'INVENTORY');

-- CreateEnum
CREATE TYPE "app"."ChatRole" AS ENUM ('USER', 'ASSISTANT', 'TOOL');

-- CreateEnum
CREATE TYPE "app"."ToolCallStatus" AS ENUM ('OK', 'INVALID_ARGS', 'ERROR');

-- CreateEnum
CREATE TYPE "app"."LlmCallStatus" AS ENUM ('OK', 'ERROR');

-- CreateEnum
CREATE TYPE "app"."ReportStatus" AS ENUM ('QUEUED', 'RUNNING', 'DONE', 'FAILED');

-- CreateTable
CREATE TABLE "app"."User" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "app"."UserRole" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."RefreshToken" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."Dataset" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "source" "app"."DatasetSource" NOT NULL,
    "status" "app"."DatasetStatus" NOT NULL,
    "dateFrom" DATE,
    "dateTo" DATE,
    "rowCounts" JSONB,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Dataset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."ImportRun" (
    "id" UUID NOT NULL,
    "datasetId" UUID NOT NULL,
    "fileType" "app"."ImportFileType" NOT NULL,
    "accepted" INTEGER NOT NULL DEFAULT 0,
    "rejected" INTEGER NOT NULL DEFAULT 0,
    "rejectedSamples" JSONB NOT NULL DEFAULT '[]',
    "status" "app"."ImportRunStatus" NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "ImportRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."ChatThread" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "datasetId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatThread_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."ChatMessage" (
    "id" UUID NOT NULL,
    "threadId" UUID NOT NULL,
    "role" "app"."ChatRole" NOT NULL,
    "content" TEXT NOT NULL,
    "parts" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."ToolCallAudit" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "datasetId" UUID NOT NULL,
    "messageId" UUID,
    "reportId" UUID,
    "toolName" TEXT NOT NULL,
    "args" JSONB NOT NULL,
    "rowCount" INTEGER NOT NULL,
    "durationMs" INTEGER NOT NULL,
    "status" "app"."ToolCallStatus" NOT NULL,
    "error" TEXT,
    "correlationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ToolCallAudit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."LlmCallAudit" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "messageId" UUID,
    "reportId" UUID,
    "model" TEXT NOT NULL,
    "promptTokens" INTEGER NOT NULL,
    "completionTokens" INTEGER NOT NULL,
    "durationMs" INTEGER NOT NULL,
    "costEstimate" DECIMAL(18,4) NOT NULL,
    "status" "app"."LlmCallStatus" NOT NULL,
    "correlationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LlmCallAudit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."Report" (
    "id" UUID NOT NULL,
    "datasetId" UUID NOT NULL,
    "requestedById" UUID NOT NULL,
    "weekStart" DATE NOT NULL,
    "status" "app"."ReportStatus" NOT NULL,
    "contentMd" TEXT,
    "kpis" JSONB,
    "jobId" TEXT,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "Report_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sandbox"."Store" (
    "id" UUID NOT NULL,
    "datasetId" UUID NOT NULL,
    "externalId" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Store_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sandbox"."Category" (
    "id" UUID NOT NULL,
    "datasetId" UUID NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sandbox"."Product" (
    "id" UUID NOT NULL,
    "datasetId" UUID NOT NULL,
    "externalId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "categoryId" UUID NOT NULL,
    "unitPrice" DECIMAL(18,4) NOT NULL,
    "unitCost" DECIMAL(18,4) NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sandbox"."SalesLine" (
    "id" BIGSERIAL NOT NULL,
    "datasetId" UUID NOT NULL,
    "businessDate" DATE NOT NULL,
    "storeId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "quantity" DECIMAL(18,4) NOT NULL,
    "netAmount" DECIMAL(18,4) NOT NULL,
    "grossAmount" DECIMAL(18,4) NOT NULL,
    "checkRef" TEXT NOT NULL,

    CONSTRAINT "SalesLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sandbox"."InventorySnapshot" (
    "id" BIGSERIAL NOT NULL,
    "datasetId" UUID NOT NULL,
    "snapshotDate" DATE NOT NULL,
    "storeId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "onHandQty" DECIMAL(18,4) NOT NULL,
    "reorderLevel" DECIMAL(18,4) NOT NULL,

    CONSTRAINT "InventorySnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "app"."User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "RefreshToken_tokenHash_key" ON "app"."RefreshToken"("tokenHash");

-- CreateIndex
CREATE INDEX "RefreshToken_userId_idx" ON "app"."RefreshToken"("userId");

-- CreateIndex
CREATE INDEX "ImportRun_datasetId_idx" ON "app"."ImportRun"("datasetId");

-- CreateIndex
CREATE INDEX "ChatThread_userId_idx" ON "app"."ChatThread"("userId");

-- CreateIndex
CREATE INDEX "ChatThread_datasetId_idx" ON "app"."ChatThread"("datasetId");

-- CreateIndex
CREATE INDEX "ChatMessage_threadId_idx" ON "app"."ChatMessage"("threadId");

-- CreateIndex
CREATE INDEX "ToolCallAudit_createdAt_idx" ON "app"."ToolCallAudit"("createdAt");

-- CreateIndex
CREATE INDEX "ToolCallAudit_userId_createdAt_idx" ON "app"."ToolCallAudit"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "LlmCallAudit_userId_createdAt_idx" ON "app"."LlmCallAudit"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Report_requestedById_idx" ON "app"."Report"("requestedById");

-- CreateIndex
CREATE UNIQUE INDEX "Report_datasetId_weekStart_key" ON "app"."Report"("datasetId", "weekStart");

-- CreateIndex
CREATE UNIQUE INDEX "Store_datasetId_externalId_key" ON "sandbox"."Store"("datasetId", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "Category_datasetId_name_key" ON "sandbox"."Category"("datasetId", "name");

-- CreateIndex
CREATE INDEX "Product_datasetId_categoryId_idx" ON "sandbox"."Product"("datasetId", "categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "Product_datasetId_externalId_key" ON "sandbox"."Product"("datasetId", "externalId");

-- CreateIndex
CREATE INDEX "SalesLine_datasetId_businessDate_idx" ON "sandbox"."SalesLine"("datasetId", "businessDate");

-- CreateIndex
CREATE INDEX "SalesLine_datasetId_productId_businessDate_idx" ON "sandbox"."SalesLine"("datasetId", "productId", "businessDate");

-- CreateIndex
CREATE INDEX "SalesLine_datasetId_storeId_businessDate_idx" ON "sandbox"."SalesLine"("datasetId", "storeId", "businessDate");

-- CreateIndex
CREATE INDEX "InventorySnapshot_datasetId_snapshotDate_idx" ON "sandbox"."InventorySnapshot"("datasetId", "snapshotDate");

-- AddForeignKey
ALTER TABLE "app"."RefreshToken" ADD CONSTRAINT "RefreshToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "app"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Dataset" ADD CONSTRAINT "Dataset_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "app"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."ImportRun" ADD CONSTRAINT "ImportRun_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "app"."Dataset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."ChatThread" ADD CONSTRAINT "ChatThread_userId_fkey" FOREIGN KEY ("userId") REFERENCES "app"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."ChatThread" ADD CONSTRAINT "ChatThread_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "app"."Dataset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."ChatMessage" ADD CONSTRAINT "ChatMessage_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "app"."ChatThread"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."ToolCallAudit" ADD CONSTRAINT "ToolCallAudit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "app"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."ToolCallAudit" ADD CONSTRAINT "ToolCallAudit_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "app"."Dataset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."ToolCallAudit" ADD CONSTRAINT "ToolCallAudit_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "app"."ChatMessage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."ToolCallAudit" ADD CONSTRAINT "ToolCallAudit_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "app"."Report"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."LlmCallAudit" ADD CONSTRAINT "LlmCallAudit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "app"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."LlmCallAudit" ADD CONSTRAINT "LlmCallAudit_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "app"."ChatMessage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."LlmCallAudit" ADD CONSTRAINT "LlmCallAudit_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "app"."Report"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Report" ADD CONSTRAINT "Report_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "app"."Dataset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Report" ADD CONSTRAINT "Report_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "app"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sandbox"."Store" ADD CONSTRAINT "Store_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "app"."Dataset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sandbox"."Category" ADD CONSTRAINT "Category_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "app"."Dataset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sandbox"."Product" ADD CONSTRAINT "Product_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "app"."Dataset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sandbox"."Product" ADD CONSTRAINT "Product_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "sandbox"."Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sandbox"."SalesLine" ADD CONSTRAINT "SalesLine_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "app"."Dataset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sandbox"."SalesLine" ADD CONSTRAINT "SalesLine_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "sandbox"."Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sandbox"."SalesLine" ADD CONSTRAINT "SalesLine_productId_fkey" FOREIGN KEY ("productId") REFERENCES "sandbox"."Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sandbox"."InventorySnapshot" ADD CONSTRAINT "InventorySnapshot_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "app"."Dataset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sandbox"."InventorySnapshot" ADD CONSTRAINT "InventorySnapshot_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "sandbox"."Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sandbox"."InventorySnapshot" ADD CONSTRAINT "InventorySnapshot_productId_fkey" FOREIGN KEY ("productId") REFERENCES "sandbox"."Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
