import { describe, expect, it } from "vitest";

import { estimateCostUsd } from "./cost";

describe("estimateCostUsd", () => {
  it("computes USD from per-million-token prices", () => {
    expect(estimateCostUsd(1_000_000, 500_000, 0.15, 0.6)).toBe(0.45);
  });

  it("returns 0 when prices are 0", () => {
    expect(estimateCostUsd(1000, 2000, 0, 0)).toBe(0);
  });
});
