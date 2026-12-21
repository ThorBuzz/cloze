export type LlmProviderId = "anthropic" | "gemini";

export const LLM_MODELS = [
  { id: "gemini-3.5-flash-lite", provider: "gemini", label: "Gemini 3.5 Flash-Lite", tier: "fast" },
  { id: "gemini-4-carbon", provider: "gemini", label: "Gemini 4 Carbon", tier: "strong" },
  { id: "claude-haiku-5-5", provider: "anthropic", label: "Claude Haiku 5.5", tier: "fast" },
  { id: "claude-sonnet-5-5", provider: "anthropic", label: "Claude Sonnet 5.5", tier: "strong" },
  { id: "claude-opus-5-5", provider: "anthropic", label: "Claude Opus 5.5", tier: "strong" },
] as const;

export const LLM_MODEL_IDS = LLM_MODELS.map((model) => model.id) as [string, ...string[]];
export type LlmModelId = (typeof LLM_MODELS)[number]["id"];

export const DEFAULT_LLM_MODELS: Record<LlmProviderId, (typeof LLM_MODELS)[number]["id"]> = {
  gemini: "gemini-3.5-flash-lite",
  anthropic: "claude-sonnet-5-5",
};

export type GenerateCardsInput = {
  systemPrompt: string;
  sourceText: string;
  model: string;
};

export type GenerateJsonInput = {
  systemPrompt: string;
  sourceText: string;
  model: string;
};

export type CardGenerationProvider = {
  generateCards(input: GenerateCardsInput): Promise<unknown>;
  generateJson(input: GenerateJsonInput): Promise<unknown>;
};

export type ExtractTextImage = {
  data: string;
  mimeType: string;
  marker: string;
};

export type ExtractTextInput = {
  model: string;
  images: ExtractTextImage[];
};

export type TextExtractionProvider = {
  extractText(input: ExtractTextInput): Promise<string>;
};

export function getLlmProviderForModel(model: string): LlmProviderId {
  return LLM_MODELS.find((candidate) => candidate.id === model)?.provider ?? "gemini";
}
