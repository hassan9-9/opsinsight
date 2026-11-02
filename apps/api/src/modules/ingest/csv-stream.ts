import { createReadStream } from "node:fs";

import type { ImportFileType } from "@opsinsight/shared";
import { parse } from "csv-parse";

import { headerMismatch, headersFor } from "./csv-template";

export class HeaderMismatchError extends Error {
  readonly expected: readonly string[];
  readonly received: readonly string[];

  constructor(message: string, expected: readonly string[], received: readonly string[]) {
    super(message);
    this.name = "HeaderMismatchError";
    this.expected = expected;
    this.received = received;
  }
}

/** Stream data rows after the header. Throws HeaderMismatchError before any row is yielded. */
export async function* iterateDataRows(
  filePath: string,
  fileType: ImportFileType,
): AsyncGenerator<{ rowNumber: number; cells: string[] }> {
  const expected = headersFor(fileType);
  const parser = createReadStream(filePath, { encoding: "utf8" }).pipe(
    parse({
      bom: true,
      columns: false,
      skip_empty_lines: true,
      trim: true,
      relax_column_count: true,
    }),
  );

  let rowNumber = 0;
  let sawHeader = false;
  for await (const record of parser) {
    const cells = asCells(record);
    rowNumber += 1;
    if (!sawHeader) {
      const mismatch = headerMismatch(expected, cells);
      if (mismatch) throw new HeaderMismatchError(mismatch, expected, cells);
      sawHeader = true;
      continue;
    }
    yield { rowNumber, cells };
  }

  if (!sawHeader) throw new HeaderMismatchError("CSV file is empty", expected, []);
}

function asCells(record: unknown): string[] {
  if (!Array.isArray(record)) throw new Error("CSV parser returned a non-string row");
  const cells: string[] = [];
  for (const cell of record as unknown[]) {
    if (typeof cell !== "string") throw new Error("CSV parser returned a non-string row");
    cells.push(cell);
  }
  return cells;
}
