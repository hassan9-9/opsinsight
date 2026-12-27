/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { API_BASE, setAccessToken } from "@/lib/api";

import { downloadTemplate, templateDownloadPath } from "./api";

describe("downloadTemplate", () => {
  beforeEach(() => {
    setAccessToken("secret-token");
    vi.stubGlobal("fetch", vi.fn());
    vi.stubGlobal(
      "URL",
      class {
        static createObjectURL = vi.fn(() => "blob:mock");
        static revokeObjectURL = vi.fn();
      },
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    setAccessToken(null);
  });

  it("fetches the template path without putting the token in the URL", async () => {
    const blob = new Blob(["sku,name\n"], { type: "text/csv" });
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValueOnce(
      new Response(blob, {
        status: 200,
        headers: {
          "Content-Type": "text/csv",
          "Content-Disposition": 'attachment; filename="products.csv"',
        },
      }),
    );

    const click = vi.fn();
    const remove = vi.fn();
    const createElement = vi.spyOn(document, "createElement");
    createElement.mockImplementation(((tag: string) => {
      if (tag === "a") {
        return {
          href: "",
          download: "",
          rel: "",
          click,
          remove,
        } as unknown as HTMLAnchorElement;
      }
      return HTMLElement.prototype.constructor
        ? document.createElement.bind(document)(tag)
        : ({ tagName: tag } as unknown as HTMLElement);
    }) as typeof document.createElement);

    // Avoid recursion through the spy: restore for non-anchor tags via real createElement.
    const realCreate = Document.prototype.createElement.bind(document);
    createElement.mockImplementation(((tag: string, options?: ElementCreationOptions) => {
      if (tag === "a") {
        return { href: "", download: "", rel: "", click, remove } as unknown as HTMLAnchorElement;
      }
      return realCreate(tag, options);
    }) as typeof document.createElement);

    const appendChild = vi.spyOn(document.body, "appendChild").mockImplementation((node) => node);

    await downloadTemplate("PRODUCTS");

    expect(templateDownloadPath("PRODUCTS")).toBe(`${API_BASE}/datasets/templates/PRODUCTS`);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(`${API_BASE}/datasets/templates/PRODUCTS`);
    expect(String(fetchMock.mock.calls[0]?.[0])).not.toContain("secret-token");
    expect(String(fetchMock.mock.calls[0]?.[0])).not.toContain("accessToken");

    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    const headers = new Headers(init.headers);
    expect(headers.get("Authorization")).toBe("Bearer secret-token");
    expect(click).toHaveBeenCalledOnce();

    appendChild.mockRestore();
    createElement.mockRestore();
  });
});
