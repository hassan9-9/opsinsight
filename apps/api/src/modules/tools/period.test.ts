import { describe, expect, it } from "vitest";

import { resolvePeriod, resolvePreset } from "./period";

const dataset = { dateFrom: "2025-01-01", dateTo: "2025-12-31" };

describe("period presets", () => {
  it("resolves last_month against December 2025 as November 2025", () => {
    expect(resolvePreset("last_month", "2025-12-31")).toEqual({
      from: "2025-11-01",
      to: "2025-11-30",
    });
  });

  it("resolves last_quarter against December 2025 as Q3", () => {
    expect(resolvePreset("last_quarter", "2025-12-31")).toEqual({
      from: "2025-07-01",
      to: "2025-09-30",
    });
  });

  it("resolves last_quarter crossing a year boundary from January", () => {
    expect(resolvePreset("last_quarter", "2025-01-15")).toEqual({
      from: "2024-10-01",
      to: "2024-12-31",
    });
  });

  it("resolves last_12_weeks as 84 days ending on dateTo", () => {
    expect(resolvePreset("last_12_weeks", "2025-12-31")).toEqual({
      from: "2025-10-09",
      to: "2025-12-31",
    });
  });

  it("resolves ytd as January 1 through dateTo of that year", () => {
    expect(resolvePreset("ytd", "2025-12-31")).toEqual({
      from: "2025-01-01",
      to: "2025-12-31",
    });
  });

  it("never uses today's date when resolving a preset", () => {
    const first = resolvePeriod("last_month", dataset);
    const second = resolvePeriod("last_month", dataset);
    expect(first).toEqual(second);
    expect(first.to).toBe("2025-11-30");
  });

  it("rejects an explicit range outside the dataset", () => {
    expect(() => resolvePeriod({ from: "2024-01-01", to: "2024-01-31" }, dataset)).toThrow(
      /before the dataset dateFrom/,
    );
  });
});
