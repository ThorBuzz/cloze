import type { CardGenerationProvider, ExtractTextInput, GenerateCardsInput, GenerateJsonInput, TextExtractionProvider } from "./provider";

export class ProviderError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
    this.name = "ProviderError";
  }
}

type GeminiErrorResponse = {
  error?: {
    code?: number;
    status?: string;
    message?: string;
    details?: unknown[];
  };
};

function firstSentence(message: string) {
  return message.split(/(?<=[.!?])\s+/u, 1)[0]?.trim() ?? "";
}

function sanitizeGeminiMessage(message: string, apiKey: string, sensitiveText: string[]) {
  let sanitized = message
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, "[redacted]")
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]");
  for (const secret of [apiKey, ...sensitiveText].filter(Boolean).sort((a, b) => b.length - a.length)) {
    sanitized = sanitized.replaceAll(secret, "[redacted]");
  }
  const promptTokens = new Set(
    sensitiveText.flatMap((text) => text.match(/[\p{L}\p{N}_-]{2,}/gu) ?? []).map((token) => token.toLowerCase()),
  );
  if (promptTokens.size) {
    sanitized = sanitized.replace(/[\p{L}\p{N}_-]{2,}/gu, (token) =>
      promptTokens.has(token.toLowerCase()) ? "[redacted]" : token,
    );
  }
  return sanitized.replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
}

function summarizeGeminiDetails(details: unknown, apiKey: string, sensitiveText: string[]) {
  if (!Array.isArray(details)) return [];
  return details.map((detail) => {
    if (!detail || typeof detail !== "object") return {};
    const record = detail as Record<string, unknown>;
    const summary: Record<string, unknown> = {};
    for (const key of ["@type", "reason", "domain"] as const) {
      if (typeof record[key] === "string") {
        summary[key] = sanitizeGeminiMessage(record[key], apiKey, sensitiveText);
      }
    }
    if (Array.isArray(record.fieldViolations)) {
      summary.fields = record.fieldViolations.flatMap((violation) => {
        if (!violation || typeof violation !== "object") return [];
        const field = (violation as Record<string, unknown>).field;
        return typeof field === "string" ? [sanitizeGeminiMessage(field, apiKey, sensitiveText)] : [];
      });
    }
    return summary;
  });
}

async function geminiError(response: Response, apiKey: string, sensitiveText: string[], operation: string) {
  let envelope: GeminiErrorResponse = {};
  try {
    envelope = await response.json() as GeminiErrorResponse;
  } catch {
    // Keep an unreadable provider body out of logs and user-visible errors.
  }
  const error = envelope.error;
  const rawMessage = typeof error?.message === "string" ? error.message : "The request was rejected.";
  const message = sanitizeGeminiMessage(rawMessage, apiKey, sensitiveText);
  const shortMessage = firstSentence(message) || "The request was rejected.";
  const details = summarizeGeminiDetails(error?.details, apiKey, sensitiveText);
  console.error("Gemini API request failed", {
    operation,
    httpStatus: response.status,
    apiStatus: typeof error?.status === "string" ? error.status : undefined,
    apiCode: typeof error?.code === "number" ? error.code : undefined,
    message: shortMessage,
    details,
  });
  return new ProviderError(`Gemini couldn't process the request (${response.status}): ${shortMessage}`, response.status);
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
          mainSection: { type: "string", enum: ["Internal Medicine", "Surgery", "Obstetrics & Gynecology", "Pediatrics", "Community Health", "Basic Science", "Other"] },
          topic: { type: "string" },
          paper: { type: "string" },
          discipline: { type: "string" },
          tags: { type: "array", items: { type: "string" } },
          sourceQuote: { type: "string" },
          needsVerification: { type: "boolean" },
          verificationReason: { type: "string" },
        },
        required: ["text", "extra", "mainSection", "topic", "paper", "discipline", "tags", "sourceQuote", "needsVerification"],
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
            responseJsonSchema: geminiCardSchema,
          },
        }),
      });

      if (!response.ok) {
        throw await geminiError(response, apiKey, [systemPrompt, sourceText], "generateCards");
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
        const parsed = JSON.parse(text) as { cards?: Array<Record<string, unknown>> };
        if (Array.isArray(parsed.cards)) {
          return {
            ...parsed,
            cards: parsed.cards.map((card) => ({
              ...card,
              verificationReason: typeof card.verificationReason === "string" ? card.verificationReason : null,
            })),
          };
        }
        return parsed;
      } catch {
        throw new ProviderError("Gemini returned malformed JSON", 502);
      }
    },
    async generateJson({ systemPrompt, sourceText, model }: GenerateJsonInput) {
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
          generationConfig: { responseMimeType: "application/json" },
        }),
      });
      if (!response.ok) throw await geminiError(response, apiKey, [systemPrompt, sourceText], "generateStructuredOutput");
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
        throw await geminiError(response, apiKey, [prompt, ...images.map((image) => image.marker)], "extractText");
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
