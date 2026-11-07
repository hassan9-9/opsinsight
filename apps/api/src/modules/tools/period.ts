import type { PeriodInput, PeriodPreset, PeriodRange } from "@opsinsight/shared";

export class PeriodResolutionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PeriodResolutionError";
  }
}

/**
 * Resolve a period input against the dataset's dateTo (and dateFrom for bounds checks).
 * Presets never use the wall clock, so a frozen demo year stays meaningful.
 */
export function resolvePeriod(
  input: PeriodInput,
  dataset: { dateFrom: string | null; dateTo: string | null },
): PeriodRange {
  if (typeof input !== "string") {
    assertWithinDataset(input, dataset);
    return input;
  }
  if (!dataset.dateTo) {
    throw new PeriodResolutionError(
      "Dataset has no dateTo; named period presets cannot be resolved",
    );
  }
  const resolved = resolvePreset(input, dataset.dateTo);
  assertWithinDataset(resolved, dataset);
  return resolved;
}

export function resolvePreset(preset: PeriodPreset, dateToIso: string): PeriodRange {
  const anchor = parseUtcDate(dateToIso);
  const year = anchor.getUTCFullYear();
  const month = anchor.getUTCMonth();

  if (preset === "last_month") {
    const firstOfAnchorMonth = utcDate(year, month, 1);
    const to = addUtcDays(firstOfAnchorMonth, -1);
    const from = utcDate(to.getUTCFullYear(), to.getUTCMonth(), 1);
    return { from: formatUtcDate(from), to: formatUtcDate(to) };
  }

  if (preset === "last_quarter") {
    const quarter = Math.floor(month / 3);
    const prevQuarter = quarter === 0 ? 3 : quarter - 1;
    const prevYear = quarter === 0 ? year - 1 : year;
    const fromMonth = prevQuarter * 3;
    const from = utcDate(prevYear, fromMonth, 1);
    const to = addUtcDays(utcDate(prevYear, fromMonth + 3, 1), -1);
    return { from: formatUtcDate(from), to: formatUtcDate(to) };
  }

  if (preset === "last_12_weeks") {
    const from = addUtcDays(anchor, -(12 * 7 - 1));
    return { from: formatUtcDate(from), to: dateToIso };
  }

  // ytd
  return { from: formatUtcDate(utcDate(year, 0, 1)), to: dateToIso };
}

function assertWithinDataset(
  range: PeriodRange,
  dataset: { dateFrom: string | null; dateTo: string | null },
): void {
  if (dataset.dateFrom && range.from < dataset.dateFrom) {
    throw new PeriodResolutionError(
      `period.from ${range.from} is before the dataset dateFrom ${dataset.dateFrom}`,
    );
  }
  if (dataset.dateTo && range.to > dataset.dateTo) {
    throw new PeriodResolutionError(
      `period.to ${range.to} is after the dataset dateTo ${dataset.dateTo}`,
    );
  }
}

export function parseUtcDate(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new Error(`Invalid ISO date: ${value}`);
  return utcDate(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function formatUtcDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function utcDate(year: number, monthIndex: number, day: number): Date {
  return new Date(Date.UTC(year, monthIndex, day));
}

function addUtcDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}
