import { describe, expect, it } from "vitest";

import { statusAfterImport } from "./ready";

describe("statusAfterImport", () => {
  it("is READY only when products, stores, and sales all exist", () => {
    expect(statusAfterImport({ products: 1, stores: 1, salesLines: 1 })).toBe("READY");
    expect(statusAfterImport({ products: 10, stores: 2, salesLines: 500 })).toBe("READY");
  });

  it("stays IMPORTING when sales are missing, even if inventory would exist", () => {
    expect(statusAfterImport({ products: 2, stores: 1, salesLines: 0 })).toBe("IMPORTING");
    expect(statusAfterImport({ products: 0, stores: 1, salesLines: 4 })).toBe("IMPORTING");
    expect(statusAfterImport({ products: 1, stores: 0, salesLines: 4 })).toBe("IMPORTING");
  });
});
