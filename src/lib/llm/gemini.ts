import type { CardGenerationProvider, ExtractTextInput, GenerateCardsInput, TextExtractionProvider } from "./provider";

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

export function createGeminiProvider(apiKey: string): CardGenerationProvider & TextExtractionProvider {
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
    async extractText({ model, images }: ExtractTextInput) {
      if (!apiKey) throw new ProviderError("GEMINI_API_KEY is not configured.", 503);
      const prompt = [
        "Transcribe visible text VERBATIM in reading order. Render tables as Markdown tables.",
        "Keep numbers, units, doses, lab values and abbreviations exactly as written.",
        "Describe each diagram or figure in one short line as [Figure: ...] without inventing labels.",
        "Mark unreadable content as [illegible] and uncertain characters as [?].",
        "Never add medical facts that are not visible. Never transcribe patient names or identifiers; replace them with [redacted].",
        "Return plain text only. Put the exact supplied page/image marker on its own line immediately before each transcription.",
        ...images.map((image) => `Image marker: ${image.marker}`),
      ].join("\n");
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [{
            role: "user",
            parts: [
              { text: prompt },
              ...images.flatMap((image) => [
                { text: image.marker },
                { inlineData: { mimeType: image.mimeType, data: image.data } },
              ]),
            ],
          }],
        }),
      });

      if (!response.ok) {
        if (response.status === 429) throw new ProviderError("AI extraction is busy. Try again shortly.", 429);
        if (response.status === 401 || response.status === 403) throw new ProviderError("AI extraction is unavailable because the server's Gemini project is restricted.", 403);
        throw new ProviderError(`AI extraction failed (${response.status}).`, response.status);
      }

      const data = await response.json() as {
        promptFeedback?: { blockReason?: string };
        candidates?: Array<{ finishReason?: string; content?: { parts?: Array<{ text?: string }> } }>;
      };
      if (data.promptFeedback?.blockReason) {
        throw new ProviderError("AI extraction was blocked. Crop out sensitive content and try again.", 422);
      }
      const candidate = data.candidates?.[0];
      if (!candidate) throw new ProviderError("AI returned no extraction results. Try this batch again.", 502);
      if (candidate.finishReason === "SAFETY") {
        throw new ProviderError("AI could not process this image batch safely. Crop sensitive content and try again.", 422);
      }
      if (candidate.finishReason && candidate.finishReason !== "STOP") {
        throw new ProviderError("AI could not finish this extraction. Try a smaller batch.", 422);
      }
      const text = candidate.content?.parts?.map((part) => part.text ?? "").join("").trim();
      if (!text) throw new ProviderError("AI returned an empty extraction. Try this batch again.", 502);
      return text;
    },
  };
}
