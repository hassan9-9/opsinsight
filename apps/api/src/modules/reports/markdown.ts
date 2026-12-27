import type { Kpis } from "@opsinsight/shared";

export type RenderReportMarkdownInput = {
  datasetName: string;
  kpis: Kpis;
  narrative: string;
  generatedAt: Date;
  model: string;
};

/** Deterministic Markdown template for a weekly management report. */
export function renderReportMarkdown(input: RenderReportMarkdownInput): string {
  const { kpis, datasetName, narrative, generatedAt, model } = input;
  const h = kpis.headline;
  const wowPct = h.wowNetSalesPct === null ? "n/a" : `${h.wowNetSalesPct.toFixed(2)}%`;

  const lines: string[] = [
    `# Weekly management report — ${datasetName}`,
    "",
    `Week: **${kpis.weekStart}** to **${kpis.weekEnd}** (compared with ${kpis.previousWeekStart} to ${kpis.previousWeekEnd})`,
    "",
    "## Headline KPIs",
    "",
    "| Metric | Value |",
    "| --- | ---: |",
    `| Net sales | ${money(h.netSales)} |`,
    `| Quantity | ${qty(h.quantity)} |`,
    `| Average ticket (net / qty) | ${h.averageTicket === null ? "n/a" : money(h.averageTicket)} |`,
    `| Previous week net sales | ${money(h.previousNetSales)} |`,
    `| Week-over-week change | ${money(h.wowNetSalesChange)} (${wowPct}) |`,
    "",
    "## Daily sales (current week)",
    "",
    "| Day | Net sales | Quantity |",
    "| --- | ---: | ---: |",
    ...kpis.daily.map(
      (row) => `| ${row.bucket} | ${money(row.netRevenue)} | ${qty(row.quantity)} |`,
    ),
    "",
    "## Top sellers",
    "",
    "| Product | Category | Net sales | Quantity |",
    "| --- | --- | ---: | ---: |",
    ...kpis.topSellers.map(
      (row) =>
        `| ${row.productName} | ${row.category ?? ""} | ${money(row.netRevenue ?? 0)} | ${qty(row.quantity ?? 0)} |`,
    ),
    "",
    "## Declining products",
    "",
    "| Product | Category | Current | Comparison | Change % |",
    "| --- | --- | ---: | ---: | ---: |",
    ...kpis.decliningProducts.map(
      (row) =>
        `| ${row.productName} | ${row.category ?? ""} | ${money(row.currentRevenue ?? 0)} | ${money(row.comparisonRevenue ?? 0)} | ${row.pctChange ?? 0}% |`,
    ),
    "",
    "## Category mix",
    "",
    "| Category | Net sales | Quantity |",
    "| --- | ---: | ---: |",
    ...kpis.categories.map(
      (row) => `| ${row.category} | ${money(row.netRevenue)} | ${qty(row.quantity)} |`,
    ),
    "",
    "## Low stock",
    "",
    "| Product | Store | On hand | Reorder level | Snapshot |",
    "| --- | --- | ---: | ---: | --- |",
    ...kpis.lowStock.map(
      (row) =>
        `| ${row.productName} | ${row.storeName} | ${qty(row.onHandQty)} | ${qty(row.reorderLevel)} | ${row.snapshotDate ?? ""} |`,
    ),
    "",
    "## Action items",
    "",
    narrative.trim() || "_No narrative produced._",
    "",
    "---",
    "",
    `_Generated ${generatedAt.toISOString()} · model ${model}_`,
    "",
  ];

  return lines.join("\n");
}

export function buildNarrativeSystemPrompt(kpis: Kpis): string {
  return [
    "You write the Action items section of a weekly restaurant operations report.",
    "You may only use numbers that appear in the supplied KPIs JSON. Never invent or estimate figures.",
    "Produce 3 to 5 concrete action items as a Markdown numbered list.",
    "Keep each item to one or two sentences. No tables. No preamble.",
    "",
    "KPIs JSON:",
    JSON.stringify(kpis),
  ].join("\n");
}

function money(value: number): string {
  return value.toFixed(2);
}

function qty(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}
