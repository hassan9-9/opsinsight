/**
 * Offline eval against a live API + provider. Not part of vitest or CI.
 *
 *   pnpm --filter @opsinsight/api eval:questions
 *
 * Requires apps/api/.env with DATABASE_URL, REDIS_URL, AI_API_KEY, and a seeded demo dataset.
 */
import "dotenv/config";

import { NestFactory } from "@nestjs/core";
import type { ChatStreamEvent } from "@opsinsight/shared";

import { AppModule } from "../app.module";
import { AppConfigService } from "../config/config.service";
import { AiService } from "../modules/ai/ai.service";
import { ChatService } from "../modules/chat/chat.service";
import { DatasetsService } from "../modules/datasets/datasets.service";
import { PrismaService } from "../prisma/prisma.service";
import { DEMO_DATASET_ID, REFERENCE_QUESTIONS } from "./reference-questions";

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ["error", "warn"] });
  const config = app.get(AppConfigService);
  const datasets = app.get(DatasetsService);
  const chat = app.get(ChatService);
  const ai = app.get(AiService);
  const prisma = app.get(PrismaService);

  if (!ai.isConfigured()) {
    console.error("AI_API_KEY is not set; cannot run eval:questions");
    process.exitCode = 1;
    await app.close();
    return;
  }

  const email = (process.env.SEED_ADMIN_EMAIL ?? "admin@opsinsight.local").toLowerCase();
  const admin = await prisma.user.findFirst({
    where: { email, deletedAt: null, isActive: true },
  });
  if (!admin) {
    console.error(`Seed admin ${email} not found; run pnpm db:seed first`);
    process.exitCode = 1;
    await app.close();
    return;
  }
  const userId = admin.id;

  await datasets.activate(userId, DEMO_DATASET_ID);
  const thread = await chat.createThread(userId, "Eval questions");

  let failures = 0;

  for (const item of REFERENCE_QUESTIONS) {
    const assistant = await prisma.chatMessage.create({
      data: {
        threadId: thread.id,
        role: "ASSISTANT",
        content: "",
        parts: [],
      },
    });
    await prisma.chatMessage.create({
      data: {
        threadId: thread.id,
        role: "USER",
        content: item.question,
        parts: [{ type: "text", text: item.question }],
      },
    });

    const events: ChatStreamEvent[] = [];
    for await (const event of ai.streamAnswer({
      threadId: thread.id,
      messageId: assistant.id,
      history: [],
      userMessage: item.question,
      ctx: {
        userId,
        datasetId: DEMO_DATASET_ID,
        correlationId: `eval-${item.id}`,
      },
    })) {
      events.push(event);
    }

    const toolCalls = events.filter((e) => e.event === "tool_call");
    const toolNames = toolCalls.map((e) => (e.event === "tool_call" ? e.toolName : ""));
    const end = events.find((e) => e.event === "message_end");
    const text = events
      .filter((e) => e.event === "text_delta")
      .map((e) => (e.event === "text_delta" ? e.delta : ""))
      .join("");
    const usage =
      end && end.event === "message_end"
        ? end.usage
        : { promptTokens: 0, completionTokens: 0, model: config.get("AI_MODEL") };
    const finishReason = end && end.event === "message_end" ? end.finishReason : "error";
    const cost =
      (usage.promptTokens / 1_000_000) * config.get("AI_INPUT_COST_PER_MTOK") +
      (usage.completionTokens / 1_000_000) * config.get("AI_OUTPUT_COST_PER_MTOK");

    console.log(`\nQ${item.id}: ${item.question}`);
    console.log(
      `  tools: ${
        toolCalls.length === 0
          ? "(none)"
          : toolCalls
              .map((e) =>
                e.event === "tool_call" ? `${e.toolName}(${JSON.stringify(e.args)})` : "",
              )
              .join("; ")
      }`,
    );
    for (const event of events) {
      if (event.event === "tool_result") {
        console.log(
          `  rows[${event.toolName}]: ${event.result?.meta.rowCount ?? 0} (${event.status})`,
        );
      }
    }
    console.log(`  finishReason: ${finishReason}`);
    console.log(`  answer: ${text.slice(0, 200)}`);
    console.log(
      `  tokens: prompt=${usage.promptTokens} completion=${usage.completionTokens} cost≈$${cost.toFixed(6)} model=${usage.model}`,
    );

    if (item.expectedTool && !toolNames.includes(item.expectedTool)) {
      console.error(`  FAIL: expected tool ${item.expectedTool}, got [${toolNames.join(", ")}]`);
      failures += 1;
    }
    if (item.refuseToolsAndNumbers) {
      if (toolCalls.length > 0) {
        console.error("  FAIL: refusal question must not call tools");
        failures += 1;
      }
      if (/\d/.test(text) && /(revenue|sales|\$|forecast|predict)/i.test(text)) {
        // Soft check: digits alone are OK in "I cannot predict"; fail if it looks like figures.
        const looksLikeFigures =
          /\$?\d[\d,]*(?:\.\d+)?/.test(text) && /revenue|sales|units/i.test(text);
        if (looksLikeFigures) {
          console.error("  FAIL: refusal answer appears to invent numbers");
          failures += 1;
        }
      }
    }

    await prisma.chatMessage.update({
      where: { id: assistant.id },
      data: { content: text },
    });
  }

  await app.close();
  if (failures > 0) {
    console.error(`\nEval failed: ${failures} check(s)`);
    process.exitCode = 1;
  } else {
    console.log("\nEval passed");
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
