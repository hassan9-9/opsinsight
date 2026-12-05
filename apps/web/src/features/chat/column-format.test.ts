import { describe, expect, it } from "vitest";

import { columnFormatKind } from "./column-format";

describe("columnFormatKind", () => {
  it("uses Money for revenue/amount/sales number columns", () => {
    expect(columnFormatKind({ key: "netRevenue", label: "Revenue", type: "number" })).toBe("money");
    expect(columnFormatKind({ key: "grossAmount", label: "Amount", type: "number" })).toBe("money");
    expect(columnFormatKind({ key: "salesTotal", label: "Sales", type: "number" })).toBe("money");
  });

  it("uses Quantity for quantity columns", () => {
    expect(columnFormatKind({ key: "quantity", label: "Qty", type: "number" })).toBe("quantity");
  });

  it("leaves non-number and other keys plain", () => {
    expect(columnFormatKind({ key: "productName", label: "Name", type: "string" })).toBe("plain");
    expect(columnFormatKind({ key: "rowCount", label: "Count", type: "number" })).toBe("plain");
  });
});
