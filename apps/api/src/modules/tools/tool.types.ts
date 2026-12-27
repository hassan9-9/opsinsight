import type { ToolResult, ToolSource } from "@opsinsight/shared";
import type { ZodType } from "zod";

export type ToolContext = {
  datasetId: string;
  userId: string;
  correlationId: string;
  source: ToolSource;
  messageId?: string;
  reportId?: string;
  dateFrom: string | null;
  dateTo: string | null;
  rowLimitDefault: number;
  rowLimitMax: number;
};

export interface AnalyticalTool<TArgs = unknown> {
  readonly name: string;
  /** Short description for the model in P5. */
  readonly description: string;
  readonly argsSchema: ZodType<TArgs>;
  execute(args: TArgs, ctx: ToolContext): Promise<ToolResult>;
}
