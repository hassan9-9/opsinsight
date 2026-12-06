import { InjectQueue } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import type { ReportDetail, ReportSummary, SuggestedWeekResponse } from "@opsinsight/shared";
import { Queue } from "bullmq";

import { AppException } from "../../common/errors/app.exception";
import { formatDbDate } from "../../common/dates";
import { Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { DatasetsService } from "../datasets/datasets.service";
import { REPORTS_QUEUE } from "./reports.constants";
import { toReportDetail, toReportSummary } from "./reports.present";
import { assertMonday, defaultWeekStart, parseIsoDate } from "./week-start";

export type CreateReportInput = {
  userId: string;
  weekStart?: string;
  regenerate?: boolean;
};

/**
 * HTTP-facing report API: upsert + enqueue, list, detail, download, retry.
 * The BullMQ processor lives in the worker entrypoint only.
 */
@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly datasets: DatasetsService,
    @InjectQueue(REPORTS_QUEUE) private readonly queue: Queue,
  ) {}

  async create(input: CreateReportInput): Promise<ReportSummary> {
    const { dataset } = await this.datasets.active(input.userId);
    if (!dataset) {
      throw AppException.conflict("Activate a READY dataset before requesting a report");
    }
    if (!dataset.dateTo) {
      throw AppException.conflict("Active dataset has no date range");
    }

    const weekStart = input.weekStart ?? defaultWeekStart(dataset.dateTo);
    if (input.weekStart) {
      try {
        assertMonday(weekStart);
      } catch {
        throw AppException.validation("weekStart must be a Monday (YYYY-MM-DD)");
      }
    }

    const weekStartDate = parseIsoDate(weekStart);
    const existing = await this.prisma.report.findUnique({
      where: {
        datasetId_weekStart: { datasetId: dataset.id, weekStart: weekStartDate },
      },
      include: { dataset: { select: { name: true } } },
    });

    if (existing?.status === "DONE" && !input.regenerate) {
      return toReportSummary(existing);
    }

    const report = existing
      ? await this.prisma.report.update({
          where: { id: existing.id },
          data: {
            status: "QUEUED",
            error: null,
            contentMd: null,
            kpis: Prisma.DbNull,
            finishedAt: null,
            jobId: existing.id,
            requestedById: input.userId,
          },
          include: { dataset: { select: { name: true } } },
        })
      : await this.prisma.report.create({
          data: {
            datasetId: dataset.id,
            requestedById: input.userId,
            weekStart: weekStartDate,
            status: "QUEUED",
            jobId: undefined,
          },
          include: { dataset: { select: { name: true } } },
        });

    // jobId = reportId for BullMQ dedupe; set after create when the id is known.
    const withJobId =
      report.jobId === report.id
        ? report
        : await this.prisma.report.update({
            where: { id: report.id },
            data: { jobId: report.id },
            include: { dataset: { select: { name: true } } },
          });

    await this.enqueue(withJobId.id);
    return toReportSummary(withJobId);
  }

  async suggestedWeek(userId: string): Promise<SuggestedWeekResponse> {
    const { dataset } = await this.datasets.active(userId);
    if (!dataset) {
      throw AppException.conflict("Activate a READY dataset before requesting a report");
    }
    if (!dataset.dateTo) {
      throw AppException.conflict("Active dataset has no date range");
    }
    return {
      weekStart: defaultWeekStart(dataset.dateTo),
      datasetId: dataset.id,
      datasetName: dataset.name,
      dateTo: dataset.dateTo,
    };
  }

  async list(): Promise<ReportSummary[]> {
    const rows = await this.prisma.report.findMany({
      where: { dataset: { deletedAt: null, status: "READY" } },
      orderBy: [{ createdAt: "desc" }],
      include: { dataset: { select: { name: true } } },
    });
    return rows.map(toReportSummary);
  }

  async detail(id: string): Promise<ReportDetail> {
    const row = await this.findVisible(id);
    return toReportDetail(row);
  }

  async download(id: string): Promise<{ filename: string; content: string }> {
    const row = await this.findVisible(id);
    if (row.status !== "DONE" || !row.contentMd) {
      throw AppException.conflict("Report Markdown is only available when status is DONE");
    }
    const datasetSlug = (row.dataset?.name ?? "dataset")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const week = formatDbDate(row.weekStart);
    return {
      filename: `opsinsight-${datasetSlug || "dataset"}-${week}.md`,
      content: row.contentMd,
    };
  }

  async retry(id: string): Promise<ReportSummary> {
    const row = await this.findVisible(id);
    if (row.status !== "FAILED") {
      throw AppException.conflict("Only a FAILED report can be retried");
    }

    const jobId = row.jobId ?? row.id;
    const existingJob = await this.queue.getJob(jobId);
    if (existingJob) {
      await existingJob.remove();
    }

    const updated = await this.prisma.report.update({
      where: { id: row.id },
      data: {
        status: "QUEUED",
        error: null,
        finishedAt: null,
        jobId,
      },
      include: { dataset: { select: { name: true } } },
    });

    await this.enqueue(updated.id);
    return toReportSummary(updated);
  }

  private async enqueue(reportId: string): Promise<void> {
    const existingJob = await this.queue.getJob(reportId);
    if (existingJob) {
      await existingJob.remove();
    }
    await this.queue.add(
      "generate",
      { reportId },
      {
        jobId: reportId,
      },
    );
  }

  private async findVisible(id: string) {
    const row = await this.prisma.report.findFirst({
      where: { id, dataset: { deletedAt: null } },
      include: { dataset: { select: { name: true } } },
    });
    if (!row) throw AppException.notFound("Report", id);
    return row;
  }
}
