import { describe, expect, it } from "vitest";

import type { Kpis } from "@opsinsight/shared";

import { AI_UNAVAILABLE_NARRATIVE } from "./reports.constants";
import { buildNarrativeSystemPrompt, renderReportMarkdown } from "./markdown";

const sampleKpis: Kpis = {
  weekStart: "2025-12-22",
  weekEnd: "2025-12-28",
  previousWeekStart: "2025-12-15",
  previousWeekEnd: "2025-12-21",
  headline: {
    netSales: 150,
    quantity: 15,
    averageTicket: 10,
    previousNetSales: 100,
    wowNetSalesChange: 50,
    wowNetSalesPct: 50,
  },
  daily: [{ bucket: "2025-12-22", netRevenue: 150, quantity: 15 }],
  topSellers: [{ productName: "Burger", category: "Mains", netRevenue: 80, quantity: 4 }],
  decliningProducts: [
    {
      productName: "Soup",
      category: "Starters",
      pctChange: -20,
      currentRevenue: 40,
      comparisonRevenue: 50,
    },
  ],
  categories: [{ category: "Mains", netRevenue: 80, quantity: 4 }],
  lowStock: [
    {
      productName: "Fries",
      storeName: "Downtown",
      onHandQty: 2,
      reorderLevel: 10,
      snapshotDate: "2025-12-28",
    },
  ],
};

describe("renderReportMarkdown", () => {
  it("matches the expected Markdown snapshot", () => {
    const md = renderReportMarkdown({
      datasetName: "Demo Restaurant Group",
      kpis: sampleKpis,
      narrative: "1. Restock fries at Downtown.\n2. Promote burgers.",
      generatedAt: new Date("2026-01-01T00:00:00.000Z"),
      model: "gpt-4o-mini",
    });
    expect(md).toMatchSnapshot();
  });
});

describe("buildNarrativeSystemPrompt", () => {
  it("includes the KPIs JSON and the no-new-numbers rule", () => {
    const prompt = buildNarrativeSystemPrompt(sampleKpis);
    expect(prompt).toContain("Never invent or estimate figures");
    expect(prompt).toContain('"weekStart":"2025-12-22"');
    expect(prompt).toContain("3 to 5");
  });

  it("exposes the AI-unavailable fallback constant", () => {
    expect(AI_UNAVAILABLE_NARRATIVE).toContain("AI_API_KEY");
  });
});
