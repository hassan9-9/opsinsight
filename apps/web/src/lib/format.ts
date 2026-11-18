import type { PeriodRange } from "@opsinsight/shared";

const DEFAULT_LOCALE = "en-US";
const DEFAULT_CURRENCY = "USD";

export type FormatConfig = {
  locale: string;
  currency: string;
};

export function getFormatConfig(): FormatConfig {
  return {
    locale: process.env.NEXT_PUBLIC_LOCALE?.trim() || DEFAULT_LOCALE,
    currency: process.env.NEXT_PUBLIC_CURRENCY?.trim() || DEFAULT_CURRENCY,
  };
}

export function formatMoney(value: number, config: FormatConfig = getFormatConfig()): string {
  return new Intl.NumberFormat(config.locale, {
    style: "currency",
    currency: config.currency,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatQuantity(value: number, config: FormatConfig = getFormatConfig()): string {
  return new Intl.NumberFormat(config.locale, {
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatPeriodRange(
  period: PeriodRange,
  config: FormatConfig = getFormatConfig(),
): string {
  const formatter = new Intl.DateTimeFormat(config.locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  const from = formatter.format(new Date(`${period.from}T00:00:00.000Z`));
  const to = formatter.format(new Date(`${period.to}T00:00:00.000Z`));
  return `${from} – ${to}`;
}
