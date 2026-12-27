import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel } from "ai";

import { AppConfigService } from "../../config/config.service";

/** Builds the LanguageModel for the configured provider. */
export function createLanguageModel(config: AppConfigService): LanguageModel {
  const apiKey = config.get("AI_API_KEY");
  if (!apiKey) {
    throw new Error("AI_API_KEY is not configured");
  }
  const modelId = config.get("AI_MODEL");
  const baseURL = config.get("AI_BASE_URL");
  const provider = config.get("AI_PROVIDER");

  if (baseURL || provider === "openai-compatible") {
    if (!baseURL) {
      throw new Error("AI_BASE_URL is required when AI_PROVIDER is openai-compatible");
    }
    const compatible = createOpenAICompatible({
      name: "opsinsight",
      baseURL,
      apiKey,
    });
    return compatible.chatModel(modelId);
  }

  const openai = createOpenAI({ apiKey });
  return openai.chat(modelId);
}
