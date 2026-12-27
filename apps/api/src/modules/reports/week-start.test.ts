import { describe, expect, it } from "vitest";

import { defaultWeekStart, previousWeekStart, weekEndFromMonday } from "./week-start";

describe("defaultWeekStart", () => {
  it("returns the Monday of the week when dateTo is a Sunday (complete week)", () => {
    // 2025-12-28 is a Sunday
    expect(defaultWeekStart("2025-12-28")).toBe("2025-12-22");
  });

  it("uses the previous complete week when dateTo is a Wednesday", () => {
    // 2025-12-31 is a Wednesday; latest complete week ends 2025-12-28
    expect(defaultWeekStart("2025-12-31")).toBe("2025-12-22");
  });

  it("uses the previous week when dateTo is a Monday (week just starting)", () => {
    // 2025-12-29 is a Monday
    expect(defaultWeekStart("2025-12-29")).toBe("2025-12-22");
  });

  it("accepts a Date value", () => {
    expect(defaultWeekStart(new Date(Date.UTC(2025, 11, 31)))).toBe("2025-12-22");
  });
});

describe("week helpers", () => {
  it("computes week end and previous week start", () => {
    expect(weekEndFromMonday("2025-12-22")).toBe("2025-12-28");
    expect(previousWeekStart("2025-12-22")).toBe("2025-12-15");
  });
});
