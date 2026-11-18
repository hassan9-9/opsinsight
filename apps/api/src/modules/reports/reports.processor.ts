import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import type { Kpis } from "@opsinsight/shared";
import { Job } from "bullmq";
import { Logger } from "nestjs-pino";

import { formatDbDate } from "../../common/dates";
import { AppConfigService } from "../../config/config.service";
import { PrismaService } from "../../prisma/prisma.service";
import { AiService } from "../ai/ai.service";
import { ToolsService } from "../tools/tools.service";
import { assembleKpis } from "./kpi-assembly";
import { buildNarrativeSystemPrompt, renderReportMarkdown } from "./markdown";
import {
  AI_UNAVAILABLE_NARRATIVE,
  REPORT_DECLINING_MIN_BASELINE,
  REPORTS_QUEUE,
} from "./reports.constants";
import { previousWeekStart, weekEndFromMonday } from "./week-start";

export type ReportJobData = {
  reportId: string;
};

/**
 * BullMQ processor for weekly reports. Registered only in the worker entrypoint.
 */
@Injectable()
@Processor(REPORTS_QUEUE, {
  // Evaluated after worker.ts loads dotenv; default matches env.schema.
  concurrency: Number(process.env.REPORTS_QUEUE_CONCURRENCY ?? 2),
})
export class ReportsProcessor extends WorkerHost implements OnModuleDestroy {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tools: ToolsService,
    private readonly ai: AiService,
    private readonly config: AppConfigService,
    private readonly logger: Logger,
  ) {
    super();
  }

  async onModuleDestroy(): Promise<void> {
    // Wait for the active job (up to 30 s) before the Nest context tears down Prisma.
    const force = setTimeout(() => {
      void this.worker.close(true);
    }, 30_000);
    try {
      await this.worker.close();
    } finally {
      clearTimeout(force);
    }
  }

  async process(job: Job<ReportJobData>): Promise<void> {
    const reportId = job.data.reportId;
    const existing = await this.prisma.report.findUnique({
      where: { id: reportId },
      include: { dataset: true },
    });
    if (!existing) {
      this.logger.warn({ reportId }, "Report job skipped: report not found");
      return;
    }
    if (existing.status === "DONE" && existing.jobId === job.id) {
      this.logger.log({ reportId }, "Report job skipped: already DONE for this jobId");
      return;
    }

    await this.prisma.report.update({
      where: { id: reportId },
      data: { status: "RUNNING", error: null },
    });

    try {
      const weekStart = formatDbDate(existing.weekStart);
      const weekEnd = weekEndFromMonday(weekStart);
      const prevStart = previousWeekStart(weekStart);
      const prevEnd = weekEndFromMonday(prevStart);
      const comparisonPeriod = {
        from: addDaysIso(weekStart, -28),
        to: addDaysIso(weekStart, -1),
      };

      const ctx = {
        userId: existing.requestedById,
        datasetId: existing.datasetId,
        correlationId: `report:${reportId}`,
        source: "report" as const,
        reportId,
      };

      const [
        currentWeekDaily,
        previousWeekDaily,
        topSellers,
        decliningProducts,
        categories,
        lowStock,
      ] = await Promise.all([
        this.tools.execute({
          name: "salesSummary",
          rawArgs: { period: { from: weekStart, to: weekEnd }, groupBy: "day" },
          ...ctx,
        }),
        this.tools.execute({
          name: "salesSummary",
          rawArgs: { period: { from: prevStart, to: prevEnd }, groupBy: "day" },
          ...ctx,
        }),
        this.tools.execute({
          name: "topSellers",
          rawArgs: {
            period: { from: weekStart, to: weekEnd },
            metric: "netRevenue",
            limit: 10,
          },
          ...ctx,
        }),
        this.tools.execute({
          name: "decliningProducts",
          rawArgs: {
            currentPeriod: { from: weekStart, to: weekEnd },
            comparisonPeriod,
            minBaseline: REPORT_DECLINING_MIN_BASELINE,
            limit: 10,
          },
          ...ctx,
        }),
        this.tools.execute({
          name: "revenueByCategory",
          rawArgs: { period: { from: weekStart, to: weekEnd } },
          ...ctx,
        }),
        this.tools.execute({
          name: "lowStock",
          rawArgs: { reorderLevel: true, asOfDate: weekEnd },
          ...ctx,
        }),
      ]);

      const kpis = assembleKpis({
        weekStart,
        currentWeekDaily,
        previousWeekDaily,
        topSellers,
        decliningProducts,
        categories,
        lowStock,
      });

      const model = this.config.get("AI_MODEL");
      const narrative = await this.narrativeFor(kpis, {
        userId: existing.requestedById,
        reportId,
        correlationId: ctx.correlationId,
      });

      const contentMd = renderReportMarkdown({
        datasetName: existing.dataset.name,
        kpis,
        narrative,
        generatedAt: new Date(),
        model: this.ai.isConfigured() ? model : "none",
      });

      await this.prisma.report.update({
        where: { id: reportId },
        data: {
          status: "DONE",
          kpis: structuredClone(kpis),
          contentMd,
          finishedAt: new Date(),
          error: null,
          jobId: String(job.id),
        },
      });
    } catch (error) {
      const message = sanitizeReportError(error);
      await this.prisma.report.update({
        where: { id: reportId },
        data: {
          status: "FAILED",
          error: message,
          finishedAt: new Date(),
        },
      });
      throw error;
    }
  }

  private async narrativeFor(
    kpis: Kpis,
    ctx: { userId: string; reportId: string; correlationId: string },
  ): Promise<string> {
    if (!this.ai.isConfigured()) {
      return AI_UNAVAILABLE_NARRATIVE;
    }
    const system = buildNarrativeSystemPrompt(kpis);
    const { text } = await this.ai.generateText({
      system,
      prompt: "Write the action items now.",
      maxOutputTokens: this.config.get("REPORTS_NARRATIVE_MAX_TOKENS"),
      ctx: {
        userId: ctx.userId,
        reportId: ctx.reportId,
        correlationId: ctx.correlationId,
      },
    });
    return text;
  }
}

export function sanitizeReportError(error: unknown): string {
  if (error instanceof Error) {
    return error.message.replace(/\s+/g, " ").trim().slice(0, 240) || "Report generation failed";
  }
  return "Report generation failed";
}

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() + days);
  return formatDbDate(date);
}
