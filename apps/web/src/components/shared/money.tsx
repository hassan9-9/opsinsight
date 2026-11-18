import { formatMoney, getFormatConfig } from "@/lib/format";

type MoneyProps = {
  value: number;
  className?: string;
};

export function Money({ value, className }: MoneyProps) {
  return <span className={className}>{formatMoney(value, getFormatConfig())}</span>;
}
