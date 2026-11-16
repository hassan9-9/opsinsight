import { Injectable } from "@nestjs/common";
import type {
  ChatStreamEvent,
  ChatThread,
  ChatThreadDetail,
  MessagePart,
} from "@opsinsight/shared";
import type { Response } from "express";

import { AppException } from "../../common/errors/app.exception";
import type { Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { AiService } from "../ai/ai.service";
import { BudgetGuard } from "../ai/budget-guard";
import { encodeSse } from "../ai/sse";
import { DatasetsService } from "../datasets/datasets.service";
import { accumulateFromEvents } from "./parts-from-events";
import { titleFromContent, toChatMessage, toChatThread } from "./chat.present";

const HISTORY_LIMIT = 20;
const UNTITLED = "New chat";

@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly datasets: DatasetsService,
    private readonly ai: AiService,
    private readonly budget: BudgetGuard,
  ) {}

  async listThreads(userId: string): Promise<ChatThread[]> {
    const rows = await this.prisma.chatThread.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: {
        dataset: { select: { name: true } },
        messages: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { createdAt: true },
        },
      },
    });
    return rows.map(toChatThread);
  }

  async createThread(userId: string, title?: string): Promise<ChatThread> {
    const { dataset } = await this.datasets.active(userId);
    if (!dataset) {
      throw AppException.conflict("Activate a READY dataset before starting a chat");
    }
    const row = await this.prisma.chatThread.create({
      data: {
        userId,
        datasetId: dataset.id,
        title: title?.trim() || UNTITLED,
      },
      include: {
        dataset: { select: { name: true } },
        messages: { take: 0 },
      },
    });
    return toChatThread(row);
  }

  async getThread(userId: string, threadId: string): Promise<ChatThreadDetail> {
    const row = await this.findOwnedThread(userId, threadId);
    const messages = await this.prisma.chatMessage.findMany({
      where: { threadId },
      orderBy: { createdAt: "asc" },
    });
    return {
      ...toChatThread({
        ...row,
        messages: messages.length ? [{ createdAt: messages[messages.length - 1]!.createdAt }] : [],
      }),
      messages: messages
        .filter((message) => message.role === "USER" || message.role === "ASSISTANT")
        .map(toChatMessage),
    };
  }

  async renameThread(userId: string, threadId: string, title: string): Promise<ChatThread> {
    await this.findOwnedThread(userId, threadId);
    const row = await this.prisma.chatThread.update({
      where: { id: threadId },
      data: { title },
      include: {
        dataset: { select: { name: true } },
        messages: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { createdAt: true },
        },
      },
    });
    return toChatThread(row);
  }

  async deleteThread(userId: string, threadId: string): Promise<{ deleted: true }> {
    await this.findOwnedThread(userId, threadId);
    await this.prisma.chatThread.delete({ where: { id: threadId } });
    return { deleted: true };
  }

  async streamMessage(input: {
    userId: string;
    threadId: string;
    content: string;
    correlationId: string;
    res: Response;
    abortSignal: AbortSignal;
  }): Promise<void> {
    if (!this.ai.isConfigured()) {
      throw AppException.aiNotConfigured();
    }

    const thread = await this.findOwnedThread(input.userId, input.threadId);
    const dataset = await this.prisma.dataset.findFirst({
      where: { id: thread.datasetId, deletedAt: null },
      select: { id: true, status: true },
    });
    if (!dataset || dataset.status !== "READY") {
      throw AppException.conflict("The thread dataset is not READY");
    }

    await this.budget.assertWithinDailyCap(input.userId);

    const userMessage = await this.prisma.chatMessage.create({
      data: {
        threadId: thread.id,
        role: "USER",
        content: input.content,
        parts: [{ type: "text", text: input.content }] as Prisma.InputJsonValue,
      },
    });

    if (thread.title === UNTITLED) {
      await this.prisma.chatThread.update({
        where: { id: thread.id },
        data: { title: titleFromContent(input.content) },
      });
    }

    const assistant = await this.prisma.chatMessage.create({
      data: {
        threadId: thread.id,
        role: "ASSISTANT",
        content: "",
        parts: [],
      },
    });

    const historyRows = await this.prisma.chatMessage.findMany({
      where: {
        threadId: thread.id,
        role: { in: ["USER", "ASSISTANT"] },
        id: { notIn: [userMessage.id, assistant.id] },
      },
      orderBy: { createdAt: "desc" },
      take: HISTORY_LIMIT,
      select: { role: true, content: true, parts: true },
    });
    const history = historyRows
      .reverse()
      .map((row) => ({
        role: row.role === "ASSISTANT" ? ("ASSISTANT" as const) : ("USER" as const),
        content: textOnly(row.content, row.parts),
      }))
      .filter((row) => row.content.length > 0);

    input.res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    input.res.setHeader("Cache-Control", "no-cache, no-transform");
    input.res.setHeader("Connection", "keep-alive");
    input.res.setHeader("X-Accel-Buffering", "no");
    input.res.flushHeaders?.();

    const collected: ChatStreamEvent[] = [];
    try {
      for await (const event of this.ai.streamAnswer({
        threadId: thread.id,
        messageId: assistant.id,
        history,
        userMessage: input.content,
        ctx: {
          userId: input.userId,
          datasetId: thread.datasetId,
          correlationId: input.correlationId,
        },
        abortSignal: input.abortSignal,
      })) {
        collected.push(event);
        if (!input.res.writableEnded) {
          input.res.write(encodeSse(event));
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unexpected chat stream failure";
      const errorEvent: ChatStreamEvent = {
        event: "error",
        code: "AI_PROVIDER_ERROR",
        message,
      };
      collected.push(errorEvent);
      if (!input.res.writableEnded) {
        input.res.write(encodeSse(errorEvent));
      }
    } finally {
      const aborted = input.abortSignal.aborted;
      const { content, parts } = accumulateFromEvents(collected);
      const finalParts: MessagePart[] = aborted
        ? [
            ...parts,
            {
              type: "text",
              text: "[aborted] Client disconnected before the answer finished.",
            },
          ]
        : parts;

      await this.prisma.chatMessage.update({
        where: { id: assistant.id },
        data: {
          content,
          parts: finalParts as unknown as Prisma.InputJsonValue,
        },
      });

      if (!input.res.writableEnded) {
        input.res.end();
      }
    }
  }

  private async findOwnedThread(userId: string, threadId: string) {
    const thread = await this.prisma.chatThread.findFirst({
      where: { id: threadId, userId },
      include: { dataset: { select: { name: true } } },
    });
    if (!thread) throw AppException.notFound("Chat thread", threadId);
    return thread;
  }
}

function textOnly(content: string, parts: unknown): string {
  if (typeof content === "string" && content.trim()) return content;
  if (!Array.isArray(parts)) return "";
  return parts
    .filter(
      (part): part is { type: "text"; text: string } =>
        !!part &&
        typeof part === "object" &&
        (part as { type?: string }).type === "text" &&
        typeof (part as { text?: unknown }).text === "string",
    )
    .map((part) => part.text)
    .join("");
}
