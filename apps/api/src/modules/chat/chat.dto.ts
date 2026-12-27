import {
  chatMessageSchema,
  chatThreadDetailSchema,
  chatThreadSchema,
  createThreadRequestSchema,
  renameThreadRequestSchema,
  sendMessageRequestSchema,
} from "@opsinsight/shared";
import { createZodDto } from "nestjs-zod";

export class CreateThreadRequestDto extends createZodDto(createThreadRequestSchema) {}
export class RenameThreadRequestDto extends createZodDto(renameThreadRequestSchema) {}
export class SendMessageRequestDto extends createZodDto(sendMessageRequestSchema) {}
export class ChatThreadDto extends createZodDto(chatThreadSchema) {}
export class ChatThreadDetailDto extends createZodDto(chatThreadDetailSchema) {}
export class ChatMessageDto extends createZodDto(chatMessageSchema) {}
