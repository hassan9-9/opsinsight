import { Injectable } from "@nestjs/common";
import type { DatasetDetail, DatasetSummary } from "@opsinsight/shared";

import { AppException } from "../../common/errors/app.exception";
import { formatDbDate } from "../../common/dates";
import { PrismaService } from "../../prisma/prisma.service";
import { DescribeDatasetCache } from "../../redis/describe-dataset.cache";
import { decimalText, toDatasetSummary, toImportRun } from "./present";

const FILE_TYPES = ["PRODUCTS", "STORES", "SALES", "INVENTORY"] as const;

@Injectable()
export class DatasetsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly describeCache: DescribeDatasetCache,
  ) {}

  async list(): Promise<DatasetSummary[]> {
    const rows = await this.prisma.dataset.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: "desc" },
    });
    return rows.map(toDatasetSummary);
  }

  async detail(id: string): Promise<DatasetDetail> {
    const dataset = await this.findVisible(id);
    const [imports, products, stores, salesLines] = await Promise.all([
      this.latestImports(id),
      this.prisma.product.findMany({
        where: { datasetId: id },
        orderBy: { externalId: "asc" },
        take: 10,
        include: { category: { select: { name: true } } },
      }),
      this.prisma.store.findMany({
        where: { datasetId: id },
        orderBy: { externalId: "asc" },
        take: 5,
      }),
      this.prisma.salesLine.findMany({
        where: { datasetId: id },
        orderBy: [{ businessDate: "asc" }, { id: "asc" }],
        take: 20,
        include: {
          store: { select: { externalId: true } },
          product: { select: { externalId: true } },
        },
      }),
    ]);

    return {
      ...toDatasetSummary(dataset),
      imports,
      sample: {
        products: products.map((product) => ({
          externalId: product.externalId,
          name: product.name,
          category: product.category.name,
          unitPrice: decimalText(product.unitPrice),
          unitCost: decimalText(product.unitCost),
        })),
        stores: stores.map((store) => ({ externalId: store.externalId, name: store.name })),
        salesLines: salesLines.map((line) => ({
          businessDate: formatDbDate(line.businessDate),
          storeExternalId: line.store.externalId,
          productExternalId: line.product.externalId,
          quantity: decimalText(line.quantity),
          netAmount: decimalText(line.netAmount),
          grossAmount: decimalText(line.grossAmount),
          checkRef: line.checkRef,
        })),
      },
    };
  }

  async create(userId: string, name: string): Promise<DatasetSummary> {
    const row = await this.prisma.dataset.create({
      data: {
        name,
        source: "CSV",
        status: "IMPORTING",
        createdById: userId,
      },
    });
    return toDatasetSummary(row);
  }

  async update(id: string, input: { name?: string; archive?: true }): Promise<DatasetSummary> {
    await this.findVisible(id);
    const row = await this.prisma.dataset.update({
      where: { id },
      data: {
        name: input.name,
        status: input.archive ? "ARCHIVED" : undefined,
      },
    });
    if (input.archive) await this.clearActivePointers(id);
    return toDatasetSummary(row);
  }

  async remove(id: string): Promise<{ deleted: true }> {
    const dataset = await this.findVisible(id);
    if (dataset.source === "SEED") {
      throw AppException.conflict("Seeded datasets cannot be deleted");
    }

    await this.prisma.$transaction(
      async (tx) => {
        await tx.toolCallAudit.deleteMany({ where: { datasetId: id } });
        await tx.llmCallAudit.deleteMany({
          where: {
            OR: [{ message: { thread: { datasetId: id } } }, { report: { datasetId: id } }],
          },
        });
        await tx.chatMessage.deleteMany({ where: { thread: { datasetId: id } } });
        await tx.chatThread.deleteMany({ where: { datasetId: id } });
        await tx.report.deleteMany({ where: { datasetId: id } });
        await tx.salesLine.deleteMany({ where: { datasetId: id } });
        await tx.inventorySnapshot.deleteMany({ where: { datasetId: id } });
        await tx.product.deleteMany({ where: { datasetId: id } });
        await tx.category.deleteMany({ where: { datasetId: id } });
        await tx.store.deleteMany({ where: { datasetId: id } });
        await tx.importRun.deleteMany({ where: { datasetId: id } });
        await tx.dataset.delete({ where: { id } });
      },
      { timeout: 180_000 },
    );
    await this.describeCache.invalidate(id);
    return { deleted: true };
  }

  async activate(userId: string, id: string): Promise<DatasetSummary> {
    const dataset = await this.findVisible(id);
    if (dataset.status !== "READY") {
      throw AppException.conflict("Only a READY dataset can be activated");
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { activeDatasetId: dataset.id },
    });
    return toDatasetSummary(dataset);
  }

  async active(userId: string): Promise<{ dataset: DatasetSummary | null }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { activeDataset: true },
    });
    const dataset = user?.activeDataset;
    if (!dataset || dataset.deletedAt || dataset.status !== "READY") {
      if (user?.activeDatasetId) await this.clearActiveForUser(userId);
      return { dataset: null };
    }
    return { dataset: toDatasetSummary(dataset) };
  }

  private async latestImports(datasetId: string) {
    const runs = await Promise.all(
      FILE_TYPES.map((fileType) =>
        this.prisma.importRun.findFirst({
          where: { datasetId, fileType },
          orderBy: { startedAt: "desc" },
        }),
      ),
    );
    return runs.filter((run) => run !== null).map(toImportRun);
  }

  private async findVisible(id: string) {
    const dataset = await this.prisma.dataset.findFirst({ where: { id, deletedAt: null } });
    if (!dataset) throw AppException.notFound("Dataset", id);
    return dataset;
  }

  private async clearActivePointers(datasetId: string): Promise<void> {
    await this.prisma.user.updateMany({
      where: { activeDatasetId: datasetId },
      data: { activeDatasetId: null },
    });
  }

  private async clearActiveForUser(userId: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { activeDatasetId: null },
    });
  }
}
