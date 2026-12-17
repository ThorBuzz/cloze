import { createAnthropicProvider } from "./anthropic";
import { createGeminiProvider, ProviderError } from "./gemini";
import { DEFAULT_LLM_MODELS, getLlmProviderForModel, type CardGenerationProvider, type LlmProviderId } from "./provider";

export { ProviderError };
export * from "./provider";

export function createCardGenerationProvider(input: {
  provider: LlmProviderId;
  anthropicApiKey?: string;
  geminiApiKey?: string;
}): CardGenerationProvider {
  if (input.provider === "gemini") return createGeminiProvider(input.geminiApiKey ?? "");
  return createAnthropicProvider(input.anthropicApiKey ?? "");
}

export function resolveCardGeneration(input: {
  provider?: LlmProviderId;
  model?: string;
  anthropicApiKey?: string;
  geminiApiKey?: string;
}) {
  let provider = input.provider ?? (process.env.LLM_PROVIDER === "anthropic" ? "anthropic" : "gemini");
  let model = input.model;
  if (model) provider = getLlmProviderForModel(model);
  model = model ?? DEFAULT_LLM_MODELS[provider];
  return {
    provider,
    model,
    client: createCardGenerationProvider({
      provider,
      anthropicApiKey: input.anthropicApiKey,
      geminiApiKey: input.geminiApiKey,
    }),
  };
}
