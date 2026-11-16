import { Module } from "@nestjs/common";

import { AiModule } from "../ai/ai.module";
import { DatasetsModule } from "../datasets/datasets.module";
import { ChatController } from "./chat.controller";
import { ChatService } from "./chat.service";

@Module({
  imports: [AiModule, DatasetsModule],
  controllers: [ChatController],
  providers: [ChatService],
  exports: [ChatService],
})
export class ChatModule {}
