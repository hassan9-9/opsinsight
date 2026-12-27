import { describe, expect, it } from "vitest";

import {
  llmFiltersFromSearchParams,
  llmFiltersToSearchParams,
  parseActivityTab,
  toolFiltersFromSearchParams,
  toolFiltersToSearchParams,
  usageFiltersFromSearchParams,
  usageFiltersToSearchParams,
} from "./filters";

describe("activity filter URL mapping", () => {
  it("parses and serializes tool-call filters both ways", () => {
    const params = new URLSearchParams(
      "userId=11111111-1111-4111-8111-111111111111&source=chat&from=2024-01-01&page=2&pageSize=50",
    );
    const filters = toolFiltersFromSearchParams(params);
    expect(filters).toMatchObject({
      userId: "11111111-1111-4111-8111-111111111111",
      source: "chat",
      from: "2024-01-01",
      page: 2,
      pageSize: 50,
    });

    const back = toolFiltersToSearchParams(filters);
    expect(back.get("tab")).toBe("tools");
    expect(back.get("userId")).toBe("11111111-1111-4111-8111-111111111111");
    expect(back.get("source")).toBe("chat");
    expect(back.get("page")).toBe("2");
    expect(back.get("pageSize")).toBe("50");
  });

  it("parses llm filters and omits default page in URL", () => {
    const filters = llmFiltersFromSearchParams(new URLSearchParams("model=gpt-4o-mini&status=OK"));
    expect(filters.model).toBe("gpt-4o-mini");
    expect(filters.page).toBe(1);
    const back = llmFiltersToSearchParams(filters);
    expect(back.get("tab")).toBe("models");
    expect(back.get("page")).toBeNull();
  });

  it("maps usage date range and activity tab", () => {
    expect(parseActivityTab("usage")).toBe("usage");
    expect(parseActivityTab("nope")).toBe("tools");
    const filters = usageFiltersFromSearchParams(
      new URLSearchParams("from=2024-02-01&to=2024-02-29"),
    );
    expect(filters).toEqual({ from: "2024-02-01", to: "2024-02-29" });
    expect(usageFiltersToSearchParams(filters).get("tab")).toBe("usage");
  });
});
