import { formatDbDate } from "../../common/dates";

/**
 * Monday of the latest complete calendar week (Mon–Sun) on or before dateTo.
 * If dateTo falls mid-week, the in-progress week is incomplete and the previous week is used.
 */
export function defaultWeekStart(dateTo: string | Date): string {
  const anchor = typeof dateTo === "string" ? parseIsoDate(dateTo) : utcDateOnly(dateTo);
  const day = anchor.getUTCDay(); // 0 = Sunday … 6 = Saturday
  const daysSinceSunday = day;
  const sunday = addUtcDays(anchor, -daysSinceSunday);
  const monday = addUtcDays(sunday, -6);
  return formatDbDate(monday);
}

/** Sunday (inclusive) of the week that starts on the given Monday. */
export function weekEndFromMonday(weekStart: string): string {
  return formatDbDate(addUtcDays(parseIsoDate(weekStart), 6));
}

export function previousWeekStart(weekStart: string): string {
  return formatDbDate(addUtcDays(parseIsoDate(weekStart), -7));
}

export function assertMonday(weekStart: string): void {
  const date = parseIsoDate(weekStart);
  if (date.getUTCDay() !== 1) {
    throw new Error(`weekStart must be a Monday, got ${weekStart}`);
  }
}

export function parseIsoDate(isoDate: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) throw new Error(`Invalid ISO date: ${isoDate}`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return new Date(Date.UTC(year, month - 1, day));
}

function utcDateOnly(value: Date): Date {
  return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
}

function addUtcDays(value: Date, days: number): Date {
  const next = new Date(value.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}
