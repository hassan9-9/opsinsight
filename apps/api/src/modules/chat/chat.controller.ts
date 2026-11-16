import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { SkipThrottle, ThrottlerGuard } from "@nestjs/throttler";
import type { Request, Response } from "express";

import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RawResponse } from "../../common/decorators/raw-response.decorator";
import { getCorrelationId } from "../../common/correlation-id";
import type { AuthenticatedUser } from "../../common/guards/authenticated-user";
import {
  ChatThreadDetailDto,
  ChatThreadDto,
  CreateThreadRequestDto,
  RenameThreadRequestDto,
  SendMessageRequestDto,
} from "./chat.dto";
import { ChatService } from "./chat.service";

@ApiTags("chat")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: "Authentication required" })
@Controller("chat")
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Get("threads")
  @ApiOperation({ summary: "List the caller's chat threads (newest first)" })
  @ApiOkResponse({ type: ChatThreadDto, isArray: true })
  list(@CurrentUser() user: AuthenticatedUser): ReturnType<ChatService["listThreads"]> {
    return this.chat.listThreads(user.id);
  }

  @Post("threads")
  @ApiOperation({ summary: "Create a thread on the caller's active READY dataset" })
  @ApiBody({ type: CreateThreadRequestDto })
  @ApiCreatedResponse({ type: ChatThreadDto })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateThreadRequestDto,
  ): ReturnType<ChatService["createThread"]> {
    return this.chat.createThread(user.id, body.title);
  }

  @Get("threads/:id")
  @ApiOperation({ summary: "Thread detail with ordered messages and parts" })
  @ApiOkResponse({ type: ChatThreadDetailDto })
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
  ): ReturnType<ChatService["getThread"]> {
    return this.chat.getThread(user.id, id);
  }

  @Patch("threads/:id")
  @ApiOperation({ summary: "Rename a thread" })
  @ApiBody({ type: RenameThreadRequestDto })
  @ApiOkResponse({ type: ChatThreadDto })
  rename(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: RenameThreadRequestDto,
  ): ReturnType<ChatService["renameThread"]> {
    return this.chat.renameThread(user.id, id, body.title);
  }

  @Delete("threads/:id")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Hard-delete a thread (messages cascade; audit messageId set null)" })
  @ApiOkResponse({ schema: { example: { deleted: true } } })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
  ): ReturnType<ChatService["deleteThread"]> {
    return this.chat.deleteThread(user.id, id);
  }

  @Post("threads/:id/messages")
  @RawResponse()
  @Header("Content-Type", "text/event-stream; charset=utf-8")
  @UseGuards(ThrottlerGuard)
  @SkipThrottle({ default: true })
  @ApiProduces("text/event-stream")
  @ApiExtraModels(SendMessageRequestDto)
  @ApiOperation({
    summary: "Ask a question; response is a project-owned SSE event stream",
    description: [
      "Events (each frame is `event: <name>` + `data: <json>`):",
      "- message_start: { messageId, threadId }",
      "- text_delta: { delta }",
      "- tool_call: { callId, toolName, args }",
      "- tool_result: { callId, toolName, status, result?, error? }",
      "- chart: { callId, spec }",
      "- computed_by: { calls: [{ callId, toolName, args, rowCount, durationMs, status }] }",
      "- message_end: { messageId, usage, finishReason }",
      "- error: { code, message }",
      "",
      "Rate limit: CHAT_RATE_LIMIT_PER_MINUTE (named throttler `chat`).",
      "",
      "Example tool_call data:",
      '`{"event":"tool_call","callId":"call_1","toolName":"topSellers","args":{"period":"last_month","metric":"netRevenue","limit":10}}`',
      "",
      "Example text_delta data:",
      '`{"event":"text_delta","delta":"Top sellers by revenue last month were..."}`',
      "",
      "Example message_end data:",
      '`{"event":"message_end","messageId":"...","usage":{"promptTokens":1200,"completionTokens":180,"model":"gpt-4o-mini"},"finishReason":"stop"}`',
    ].join("\n"),
  })
  @ApiBody({ type: SendMessageRequestDto })
  @ApiTooManyRequestsResponse({ description: "Per-user chat rate limit or daily AI cap" })
  async sendMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: SendMessageRequestDto,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const abort = new AbortController();
    const onClose = () => abort.abort();
    req.on("close", onClose);

    try {
      await this.chat.streamMessage({
        userId: user.id,
        threadId: id,
        content: body.content,
        correlationId: getCorrelationId(req),
        res,
        abortSignal: abort.signal,
      });
    } finally {
      req.off("close", onClose);
    }
  }
}
