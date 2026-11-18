import { describe, expect, it } from "vitest";

import { formatMoney, formatPeriodRange, formatQuantity, getFormatConfig } from "./format";

describe("formatters", () => {
  it("formats money with the configured locale and currency", () => {
    const config = { locale: "en-US", currency: "USD" };
    expect(formatMoney(1234.5, config)).toBe("$1,234.50");
  });

  it("formats quantity without a currency symbol", () => {
    const config = { locale: "en-US", currency: "USD" };
    expect(formatQuantity(1234.567, config)).toBe("1,234.57");
  });

  it("formats a period range in UTC", () => {
    const text = formatPeriodRange(
      { from: "2024-01-01", to: "2024-01-07" },
      { locale: "en-US", currency: "USD" },
    );
    expect(text).toContain("Jan");
    expect(text).toContain("2024");
    expect(text).toContain("–");
  });

  it("exposes defaults when env vars are unset", () => {
    const config = getFormatConfig();
    expect(config.locale.length).toBeGreaterThan(0);
    expect(config.currency.length).toBeGreaterThan(0);
  });
});
