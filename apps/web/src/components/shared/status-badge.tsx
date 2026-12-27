import type { DatasetStatus, ReportStatus } from "@opsinsight/shared";

import { Badge } from "@/components/ui/badge";

export type AuditStatus = "OK" | "INVALID_ARGS" | "ERROR";

type StatusBadgeProps =
  | { kind: "dataset"; status: DatasetStatus }
  | { kind: "report"; status: ReportStatus }
  | { kind: "audit"; status: AuditStatus };

const datasetVariant: Record<
  DatasetStatus,
  "success" | "warning" | "danger" | "muted" | "secondary"
> = {
  READY: "success",
  IMPORTING: "warning",
  FAILED: "danger",
  ARCHIVED: "muted",
};

const reportVariant: Record<
  ReportStatus,
  "success" | "warning" | "danger" | "muted" | "secondary"
> = {
  DONE: "success",
  QUEUED: "secondary",
  RUNNING: "warning",
  FAILED: "danger",
};

const auditVariant: Record<AuditStatus, "success" | "warning" | "danger"> = {
  OK: "success",
  INVALID_ARGS: "warning",
  ERROR: "danger",
};

export function StatusBadge(props: StatusBadgeProps) {
  if (props.kind === "dataset") {
    return <Badge variant={datasetVariant[props.status]}>{props.status}</Badge>;
  }
  if (props.kind === "report") {
    return <Badge variant={reportVariant[props.status]}>{props.status}</Badge>;
  }
  return <Badge variant={auditVariant[props.status]}>{props.status}</Badge>;
}
