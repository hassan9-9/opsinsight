/** @vitest-environment jsdom */

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { escapeText, MarkdownLite, splitBlocks } from "./markdown-lite";

describe("splitBlocks", () => {
  it("parses headings, lists, and tables", () => {
    const md = `# Title

## Section

- alpha
- beta

1. one
2. two

| A | B |
| --- | --- |
| 1 | 2 |
`;
    expect(splitBlocks(md)).toEqual([
      { type: "heading", level: 1, text: "Title" },
      { type: "heading", level: 2, text: "Section" },
      { type: "ul", items: ["alpha", "beta"] },
      { type: "ol", items: ["one", "two"] },
      { type: "table", headers: ["A", "B"], rows: [["1", "2"]] },
    ]);
  });
});

describe("MarkdownLite", () => {
  it("renders headings, lists, and tables without injecting HTML", () => {
    render(
      <MarkdownLite
        text={`## KPI

- revenue

| Metric | Value |
| --- | --- |
| Sales | <script>alert(1)</script> |
`}
      />,
    );

    expect(screen.getByRole("heading", { level: 2, name: "KPI" })).toBeTruthy();
    expect(screen.getByText("revenue")).toBeTruthy();
    expect(screen.getByText("<script>alert(1)</script>")).toBeTruthy();
    expect(document.querySelector("script")).toBeNull();
  });
});

describe("escapeText", () => {
  it("escapes HTML special characters", () => {
    expect(escapeText(`<img src=x onerror="alert('x')"> &`)).toBe(
      "&lt;img src=x onerror=&quot;alert(&#39;x&#39;)&quot;&gt; &amp;",
    );
  });
});
