import type { CardGenerationProvider, GenerateCardsInput } from "./provider";

export class ProviderError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
    this.name = "ProviderError";
  }
}

const geminiCardSchema = {
  type: "object",
  properties: {
    cards: {
      type: "array",
      items: {
        type: "object",
        properties: {
          text: { type: "string" },
          extra: { type: "string" },
          paper: { type: "string", enum: ["P1", "P2"] },
          discipline: { type: "string", enum: ["Medicine", "Surgery", "OG", "Paeds", "CommunityHealth", "BasicScience"] },
          tags: { type: "array", items: { type: "string" } },
          sourceQuote: { type: "string" },
          needsVerification: { type: "boolean" },
          verificationReason: { type: ["string", "null"] },
        },
        required: ["text", "extra", "paper", "discipline", "tags", "sourceQuote", "needsVerification", "verificationReason"],
      },
    },
  },
  required: ["cards"],
};

export function createGeminiProvider(apiKey: string): CardGenerationProvider {
  return {
    async generateCards({ systemPrompt, sourceText, model }: GenerateCardsInput) {
      if (!apiKey) throw new ProviderError("GEMINI_API_KEY is not configured.", 503);

      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: `SOURCE MATERIAL\n${sourceText}` }] }],
          generationConfig: {
            responseMimeType: "application/json",
            responseSchema: geminiCardSchema,
          },
        }),
      });

      if (!response.ok) {
        if (response.status === 429) throw new ProviderError("Generation limit reached, try again later", 429);
        if (response.status === 401 || response.status === 403) throw new ProviderError("The server's Gemini key is not valid or its project is restricted", 403);
        throw new ProviderError(`Gemini request failed (${response.status})`, response.status);
      }

      const data = await response.json() as {
        promptFeedback?: { blockReason?: string };
        candidates?: Array<{ finishReason?: string; content?: { parts?: Array<{ text?: string }> } }>;
      };

      if (data.promptFeedback?.blockReason) {
        throw new ProviderError(`Gemini blocked the response: ${data.promptFeedback.blockReason}`, 422);
      }

      const candidate = data.candidates?.[0];
      if (!candidate) throw new ProviderError("Gemini returned no candidates", 502);
      if (candidate.finishReason && candidate.finishReason !== "STOP") {
        throw new ProviderError(`Gemini stopped the response: ${candidate.finishReason}`, 422);
      }

      const text = candidate.content?.parts?.map((part) => part.text ?? "").join("").trim();
      if (!text) throw new ProviderError("Gemini returned an empty response", 502);

      try {
        return JSON.parse(text);
      } catch {
        throw new ProviderError("Gemini returned malformed JSON", 502);
      }
    },
  };
}
