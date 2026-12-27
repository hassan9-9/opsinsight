import { formatQuantity, getFormatConfig } from "@/lib/format";

type QuantityProps = {
  value: number;
  className?: string;
};

export function Quantity({ value, className }: QuantityProps) {
  return <span className={className}>{formatQuantity(value, getFormatConfig())}</span>;
}
