import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { AppException } from "../../common/errors/app.exception";
import { AiToolAdapter, type RecordedToolCall } from "./ai-tool.adapter";

type ExecutableTool = {
  execute: (args: unknown, opts: { toolCallId: string }) => Promise<unknown>;
};

describe("AiToolAdapter", () => {
  it("keeps server datasetId and ignores a model-supplied datasetId for execution context", async () => {
    const execute = vi.fn().mockResolvedValue({
      columns: [],
      rows: [],
      meta: { period: null, storeScope: "all", rowCount: 0, truncated: false, durationMs: 1 },
    });
    const analytical = {
      name: "topSellers",
      description: "Rank products",
      argsSchema: z
        .object({
          period: z.string(),
          datasetId: z.string().optional(),
        })
        .strict(),
    };
    const adapter = new AiToolAdapter({ list: () => [analytical] } as never, { execute } as never, {
      map: () => null,
    });
    const recorded: RecordedToolCall[] = [];
    const map = adapter.build(
      {
        userId: "user-1",
        datasetId: "dataset-server",
        correlationId: "cid",
        messageId: "msg-1",
        maxToolCalls: 4,
      },
      recorded,
    );

    const sdkTool = map.topSellers as unknown as ExecutableTool;
    await sdkTool.execute(
      { period: "last_month", datasetId: "model-chosen" },
      { toolCallId: "call_1" },
    );

    expect(execute).toHaveBeenCalledWith(
      expect.objectContaining({
        datasetId: "dataset-server",
        source: "chat",
        messageId: "msg-1",
      }),
    );
    expect(recorded[0]?.status).toBe("OK");
  });

  it("converts VALIDATION_ERROR into an INVALID_ARGS recorded tool error", async () => {
    const execute = vi.fn().mockRejectedValue(AppException.validation("Invalid tool arguments"));
    const analytical = {
      name: "topSellers",
      description: "Rank products",
      argsSchema: z.object({ period: z.string() }).strict(),
    };
    const adapter = new AiToolAdapter({ list: () => [analytical] } as never, { execute } as never, {
      map: () => null,
    });
    const recorded: RecordedToolCall[] = [];
    const map = adapter.build(
      {
        userId: "user-1",
        datasetId: "dataset-server",
        correlationId: "cid",
        messageId: "msg-1",
        maxToolCalls: 4,
      },
      recorded,
    );

    const sdkTool = map.topSellers as unknown as ExecutableTool;
    await expect(
      sdkTool.execute({ period: "last_month" }, { toolCallId: "call_bad" }),
    ).rejects.toThrow(/Invalid tool arguments/);

    expect(recorded).toHaveLength(1);
    expect(recorded[0]?.status).toBe("INVALID_ARGS");
  });
});
