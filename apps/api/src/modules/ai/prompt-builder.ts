import { Injectable } from "@nestjs/common";
import type { ToolResult } from "@opsinsight/shared";

import { formatDbDate } from "../../common/dates";
import { AppConfigService } from "../../config/config.service";
import { PrismaService } from "../../prisma/prisma.service";
import { DescribeDatasetCache } from "../../redis/describe-dataset.cache";
import { DescribeDatasetTool } from "../tools/tools/describe-dataset.tool";
import type { ToolContext } from "../tools/tool.types";

/**
 * Assembles the chat system prompt from describeDataset scope, safety rules, output rules,
 * and a few reference-question examples.
 */
@Injectable()
export class PromptBuilder {
  constructor(
    private readonly cache: DescribeDatasetCache,
    private readonly describeDataset: DescribeDatasetTool,
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  async buildSystemPrompt(input: {
    datasetId: string;
    userId: string;
    correlationId: string;
  }): Promise<string> {
    const description = await this.loadDescription(input);
    const scope = formatScope(description);
    return [
      "You are OpsInsight, an operations assistant for restaurant sales and inventory data.",
      "",
      "## Dataset scope",
      scope,
      "",
      "## Rules",
      "- Answer only from tool results for this dataset. Never invent numbers.",
      "- Always state the period and store scope you used.",
      '- Use named period presets (last_month, last_quarter, last_12_weeks, ytd) relative to the dataset\'s latest date. Never use wall-clock "today".',
      "- Refuse forecasting, predictions, and anything outside this dataset. Say what you can answer instead (sales summaries, top sellers, category revenue, product trends, declining products, low stock).",
      "- If no tool was needed (clarifying question or refusal), do not state figures.",
      "",
      "## Output",
      "- Write short plain prose. Do not use markdown tables; the UI renders tables and charts from tool results.",
      "- Keep answers concise.",
      "",
      "## Examples",
      'User: "What were our top 10 selling products last month by revenue?"',
      "Assistant: call topSellers with period last_month, metric netRevenue, limit 10, then summarize the ranked products.",
      'User: "Predict next month\'s sales."',
      "Assistant: refuse. Explain forecasting is out of scope and offer last_month or last_quarter salesSummary instead.",
      'User: "Which items have unusually low stock right now?"',
      "Assistant: call lowStock (optional threshold), then list products below reorder.",
    ].join("\n");
  }

  private async loadDescription(input: {
    datasetId: string;
    userId: string;
    correlationId: string;
  }): Promise<ToolResult> {
    const cached = await this.cache.get(input.datasetId);
    if (cached) return cached;

    const dataset = await this.prisma.dataset.findFirst({
      where: { id: input.datasetId, deletedAt: null },
      select: { id: true, dateFrom: true, dateTo: true },
    });
    if (!dataset) {
      throw new Error(`Dataset ${input.datasetId} not found for prompt grounding`);
    }

    const ctx: ToolContext = {
      datasetId: dataset.id,
      userId: input.userId,
      correlationId: input.correlationId,
      source: "chat",
      dateFrom: dataset.dateFrom ? formatDbDate(dataset.dateFrom) : null,
      dateTo: dataset.dateTo ? formatDbDate(dataset.dateTo) : null,
      rowLimitDefault: this.config.get("TOOL_ROW_LIMIT_DEFAULT"),
      rowLimitMax: this.config.get("TOOL_ROW_LIMIT_MAX"),
    };

    const result = await this.describeDataset.execute({}, ctx);
    await this.cache.set(input.datasetId, result);
    return result;
  }
}

export function formatScope(description: ToolResult): string {
  const datasetRow = description.rows.find((row) => row.kind === "dataset");
  const stores = description.rows.filter((row) => row.kind === "store");
  const categories = description.rows.filter((row) => row.kind === "category");

  const name = asText(datasetRow?.name, "Unknown dataset");
  const dateFrom = asText(datasetRow?.dateFrom, "unknown");
  const dateTo = asText(datasetRow?.dateTo, "unknown");
  const storeNames = stores
    .map((row) => asText(row.storeName ?? row.storeExternalId, ""))
    .filter(Boolean);
  const categoryNames = categories.map((row) => asText(row.categoryName, "")).filter(Boolean);

  return [
    `Dataset: ${name}`,
    `Date range: ${dateFrom} to ${dateTo} (presets resolve against ${dateTo})`,
    `Stores (${storeNames.length}): ${storeNames.join(", ") || "none"}`,
    `Categories (${categoryNames.length}): ${categoryNames.join(", ") || "none"}`,
    `Counts: products=${asText(datasetRow?.products, "0")}, salesLines=${asText(datasetRow?.salesLines, "0")}, inventorySnapshots=${asText(datasetRow?.inventorySnapshots, "0")}`,
  ].join("\n");
}

function asText(value: unknown, fallback: string): string {
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return fallback;
}
