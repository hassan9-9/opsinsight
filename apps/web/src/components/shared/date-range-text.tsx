import type { PeriodRange } from "@opsinsight/shared";

import { formatPeriodRange, getFormatConfig } from "@/lib/format";

type DateRangeTextProps = {
  period: PeriodRange;
  className?: string;
};

export function DateRangeText({ period, className }: DateRangeTextProps) {
  return <span className={className}>{formatPeriodRange(period, getFormatConfig())}</span>;
}
