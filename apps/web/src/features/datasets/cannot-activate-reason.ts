import type { DatasetStatus } from "@opsinsight/shared";

export function cannotActivateReason(status: DatasetStatus): string | null {
  switch (status) {
    case "READY":
      return null;
    case "IMPORTING":
      return "Still importing — finish uploads before activating.";
    case "FAILED":
      return "Import failed — fix and re-upload before activating.";
    case "ARCHIVED":
      return "Archived datasets cannot be activated.";
    default:
      return "Only READY datasets can be activated.";
  }
}
