import { describe, expect, it, vi } from "vitest";

import { AppException } from "../../common/errors/app.exception";
import { ChatService } from "./chat.service";
import { accumulateFromEvents } from "./parts-from-events";

describe("accumulateFromEvents", () => {
  it("builds text content and ordered parts", () => {
    const { content, parts } = accumulateFromEvents([
      {
        event: "message_start",
        messageId: "00000000-0000-4000-8000-000000000011",
        threadId: "00000000-0000-4000-8000-000000000010",
      },
      {
        event: "tool_call",
        callId: "c1",
        toolName: "topSellers",
        args: { period: "last_month" },
      },
      {
        event: "tool_result",
        callId: "c1",
        toolName: "topSellers",
        status: "OK",
        result: {
          columns: [],
          rows: [],
          meta: {
            period: null,
            storeScope: "all",
            rowCount: 0,
            truncated: false,
            durationMs: 1,
          },
        },
      },
      { event: "text_delta", delta: "Hello " },
      { event: "text_delta", delta: "world" },
      { event: "computed_by", calls: [] },
      {
        event: "message_end",
        messageId: "00000000-0000-4000-8000-000000000011",
        usage: { promptTokens: 1, completionTokens: 1, model: "m" },
        finishReason: "stop",
      },
    ]);
    expect(content).toBe("Hello world");
    expect(parts.map((p) => p.type)).toEqual(["tool_call", "tool_result", "computed_by", "text"]);
  });
});

describe("ChatService ownership and persistence", () => {
  it("returns 404 for another user's thread", async () => {
    const prisma = {
      chatThread: {
        findFirst: vi.fn().mockResolvedValue(null),
      },
    };
    const service = new ChatService(prisma as never, {} as never, {} as never, {} as never);
    await expect(
      service.getThread("user-a", "00000000-0000-4000-8000-000000000099"),
    ).rejects.toBeInstanceOf(AppException);
    await expect(
      service.getThread("user-a", "00000000-0000-4000-8000-000000000099"),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("persists USER then empty ASSISTANT before streaming", async () => {
    const created: Array<{ role: string; content: string }> = [];
    const prisma = {
      chatThread: {
        findFirst: vi.fn().mockResolvedValue({
          id: "thread-1",
          userId: "user-1",
          datasetId: "ds-1",
          title: "New chat",
          dataset: { name: "Demo" },
        }),
        update: vi.fn().mockResolvedValue({}),
      },
      dataset: {
        findFirst: vi.fn().mockResolvedValue({ id: "ds-1", status: "READY" }),
      },
      chatMessage: {
        create: vi
          .fn()
          .mockImplementation(
            async ({ data }: { data: { role: string; content: string; id?: string } }) => {
              created.push({ role: data.role, content: data.content });
              return {
                id: data.role === "USER" ? "user-msg" : "asst-msg",
                ...data,
              };
            },
          ),
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn().mockResolvedValue({}),
      },
    };
    const budget = { assertWithinDailyCap: vi.fn().mockResolvedValue(undefined) };
    const ai = {
      isConfigured: () => true,
      streamAnswer: async function* () {
        yield {
          event: "message_start",
          messageId: "asst-msg",
          threadId: "thread-1",
        } as const;
        yield { event: "text_delta", delta: "Hi" } as const;
        yield {
          event: "computed_by",
          calls: [],
        } as const;
        yield {
          event: "message_end",
          messageId: "asst-msg",
          usage: { promptTokens: 1, completionTokens: 1, model: "m" },
          finishReason: "refused",
        } as const;
      },
    };
    const writes: string[] = [];
    const res = {
      setHeader: vi.fn(),
      flushHeaders: vi.fn(),
      write: vi.fn((chunk: string) => {
        writes.push(chunk);
      }),
      end: vi.fn(),
      writableEnded: false,
    };

    const service = new ChatService(prisma as never, {} as never, ai as never, budget as never);

    await service.streamMessage({
      userId: "user-1",
      threadId: "thread-1",
      content: "Hello there",
      correlationId: "cid",
      res: res as never,
      abortSignal: new AbortController().signal,
    });

    expect(created.map((c) => c.role)).toEqual(["USER", "ASSISTANT"]);
    expect(created[1]?.content).toBe("");
    expect(prisma.chatMessage.update).toHaveBeenCalledOnce();
    const updateArg = prisma.chatMessage.update.mock.calls[0]?.[0] as {
      where: { id: string };
      data: { content: string; parts: unknown[] };
    };
    expect(updateArg.where.id).toBe("asst-msg");
    expect(updateArg.data.content).toBe("Hi");
    expect(Array.isArray(updateArg.data.parts)).toBe(true);
    expect(writes.some((w) => w.includes("event: text_delta"))).toBe(true);
    expect(budget.assertWithinDailyCap).toHaveBeenCalledWith("user-1");
  });
});
