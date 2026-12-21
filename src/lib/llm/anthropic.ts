import Anthropic from "@anthropic-ai/sdk";
import { ProviderError } from "./gemini";
import type { CardGenerationProvider, GenerateCardsInput, GenerateJsonInput } from "./provider";

export function createAnthropicProvider(apiKey: string): CardGenerationProvider {
  return {
    async generateCards({ systemPrompt, sourceText, model }: GenerateCardsInput) {
      if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not configured.");
      const client = new Anthropic({ apiKey });
      let response;
      try {
        response = await client.messages.create({
        model,
        max_tokens: 7000,
        system: systemPrompt,
          messages: [{ role: "user", content: `SOURCE MATERIAL\n${sourceText}` }],
        });
      } catch (error) {
        const status = typeof error === "object" && error && "status" in error ? Number((error as { status?: number }).status) : undefined;
        if (status === 429) throw new ProviderError("Generation limit reached, try again later", 429);
        throw error;
      }
      const text = response.content
        .filter((part) => part.type === "text")
        .map((part) => part.text)
        .join("")
        .trim();
      if (!text) throw new Error("Anthropic returned an empty response.");
      try {
        return JSON.parse(text);
      } catch {
        throw new ProviderError("Anthropic returned malformed JSON", 502);
      }
    },
    async generateJson({ systemPrompt, sourceText, model }: GenerateJsonInput) {
      if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not configured.");
      const client = new Anthropic({ apiKey });
      let response;
      try {
        response = await client.messages.create({
          model,
          max_tokens: 7000,
          system: systemPrompt,
          messages: [{ role: "user", content: `SOURCE MATERIAL\n${sourceText}` }],
        });
      } catch (error) {
        const status = typeof error === "object" && error && "status" in error ? Number((error as { status?: number }).status) : undefined;
        if (status === 429) throw new ProviderError("Generation limit reached, try again later", 429);
        throw error;
      }
      const text = response.content
        .filter((part) => part.type === "text")
        .map((part) => part.text)
        .join("")
        .trim();
      if (!text) throw new Error("Anthropic returned an empty response.");
      try {
        return JSON.parse(text);
      } catch {
        throw new ProviderError("Anthropic returned malformed JSON", 502);
      }
    },
  };
}
