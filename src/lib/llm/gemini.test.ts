
import { afterEach, describe, expect, it, vi } from "vitest";
import { createGeminiProvider, ProviderError } from "./gemini";
import { DEFAULT_LLM_MODELS, LLM_MODELS } from "./provider";

const input = {
  systemPrompt: "Return JSON cards",
  sourceText: "Severe malaria causes coma and acidosis.",
  model: "gemini-3.5-flash-lite",
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Gemini REST adapter", () => {
  it("returns parsed JSON for a successful candidate", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      candidates: [{ finishReason: "STOP", content: { parts: [{ text: '{"cards":[{"ref":"k1","format":"cloze","clozeText":"SVC syndrome causes {{c1::facial edema}}.","topic":"SVC syndrome","specialty":"Internal Medicine","mainSection":"Internal Medicine","examAngle":"paper_2","lens":"classic_presentation","sourceQuote":"Elevated non-pulsatile JVD with facial edema.","needsVerification":false,"verificationReason":null,"extra":{"whyItFits":"The clinical findings fit.","distractorComparison":null,"mechanism":null}}],"recap":null}' }] } }],
    }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetch);

    const result = await createGeminiProvider("test-key").generateCards(input);
    expect(result).toEqual({ cards: [{
      ref: "k1", format: "cloze", clozeText: "SVC syndrome causes {{c1::facial edema}}.", topic: "SVC syndrome",
      specialty: "Internal Medicine", mainSection: "Internal Medicine", examAngle: "paper_2", lens: "classic_presentation",
      sourceQuote: "Elevated non-pulsatile JVD with facial edema.", needsVerification: false, verificationReason: null,
      extra: { whyItFits: "The clinical findings fit.", distractorComparison: null, mechanism: null },
    }], recap: null });
    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent");
    const body = JSON.parse(options.body as string) as {
      systemInstruction: { parts: Array<{ text: string }> };
      contents: Array<{ role: string; parts: Array<{ text: string }> }>;
      generationConfig: { responseMimeType: string; responseJsonSchema: Record<string, unknown>; responseSchema?: unknown };
    };
    expect(body.systemInstruction).toEqual({ parts: [{ text: input.systemPrompt }] });
    expect(body.contents).toEqual([{ role: "user", parts: [{ text: `SOURCE MATERIAL\n${input.sourceText}` }] }]);
    expect(body.generationConfig.responseMimeType).toBe("application/json");
    const schema = JSON.stringify(body.generationConfig.responseJsonSchema);
    expect(schema).toContain('"anyOf"');
    expect(schema).not.toContain('"oneOf"');
    expect(schema).toContain('"enum":["cloze"]');
    expect(schema).not.toContain('"const"');
    expect(schema).not.toContain('"$schema"');
    expect(schema).toContain('"vignette_action"');
    expect(schema).toContain('"mechanism_why"');
    expect(schema).toContain('"contrast_lookup"');
    expect(schema).toContain('"maxItems":20');
    expect(schema).not.toContain('"ordering_steps"');
    expect(schema).not.toContain('"error_spot"');
    expect(body.generationConfig.responseSchema).toBeUndefined();
  });

  it("uses allowlisted Gemini models documented with structured-output support", () => {
    const geminiModels = LLM_MODELS.filter((model) => model.provider === "gemini").map((model) => model.id);
    expect(geminiModels).toEqual(["gemini-3.5-flash-lite", "gemini-4-carbon"]);
    expect(DEFAULT_LLM_MODELS.gemini).toBe("gemini-3.5-flash-lite");
  });

  it("rejects malformed JSON", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      candidates: [{ finishReason: "STOP", content: { parts: [{ text: "not json" }] } }],
    }), { status: 200 })));

    await expect(createGeminiProvider("test-key").generateCards(input)).rejects.toMatchObject({ message: "Gemini returned malformed JSON", status: 502 });
  });

  it("maps 429 quota errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      error: { code: 429, status: "RESOURCE_EXHAUSTED", message: "Quota exceeded. Try again later." },
    }), { status: 429 })));
    const error = await createGeminiProvider("test-key").generateCards(input).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ProviderError);
    expect(error).toMatchObject({
      status: 429,
      message: "Gemini couldn't process the request (429): Quota exceeded.",
    });
  });

  it("maps 403 permission errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      error: { code: 403, status: "PERMISSION_DENIED", message: "Permission denied for this model." },
    }), { status: 403 })));
    await expect(createGeminiProvider("test-key").generateCards(input)).rejects.toMatchObject({
      status: 403,
      message: "Gemini couldn't process the request (403): Permission denied for this model.",
    });
  });

  it("maps Gemini 400 errors and logs only a sanitized summary", async () => {
    const sourceText = "Sensitive source phrase for testing";
    const systemPrompt = "Private prompt phrase";
    const apiKey = "test-api-secret";
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      error: {
        code: 400,
        status: "INVALID_ARGUMENT",
        message: `Invalid request. Source: ${sourceText}. Prompt: ${systemPrompt}. Key: ${apiKey}`,
        details: [{
          "@type": "type.googleapis.com/google.rpc.BadRequest",
          fieldViolations: [{ field: "generationConfig.responseJsonSchema", description: `Invalid schema for ${sourceText}` }],
        }],
      },
    }), { status: 400 })));
    const error = await createGeminiProvider(apiKey).generateCards({ ...input, systemPrompt, sourceText }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ProviderError);
    if (!(error instanceof ProviderError)) throw new Error("Expected Gemini to reject the request.");
    expect(error).toMatchObject({
      status: 400,
      message: expect.stringMatching(/^Gemini couldn't process the request \(400\): Invalid request\./),
    });
    expect(error.message).not.toContain(sourceText);
    expect(error.message).not.toContain(systemPrompt);
    expect(error.message).not.toContain(apiKey);
    const summary = JSON.stringify(log.mock.calls);
    expect(summary).toContain("INVALID_ARGUMENT");
    expect(summary).toContain("type.googleapis.com/google.rpc.BadRequest");
    expect(summary).toContain("generationConfig.responseJsonSchema");
    expect(summary).not.toContain(sourceText);
    expect(summary).not.toContain(systemPrompt);
    expect(summary).not.toContain(apiKey);
    log.mockRestore();
  });

  it("reports prompt safety blocks", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ promptFeedback: { blockReason: "SAFETY" } }), { status: 200 })));
    await expect(createGeminiProvider("test-key").generateCards(input)).rejects.toMatchObject({ message: "Gemini blocked the response: SAFETY" });
  });

  it("sends optimized images inline and returns transcription text", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      candidates: [{ finishReason: "STOP", content: { parts: [{ text: "--- Page 2 ---\nTranscribed text" }] } }],
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    const result = await createGeminiProvider("test-key").extractText({
      model: "gemini-4-hydrogen",
      images: [{ data: "aW1hZ2U=", mimeType: "image/jpeg", marker: "--- Page 2 ---" }],
    });
    const request = JSON.parse(fetch.mock.calls[0][1].body as string) as { contents: Array<{ parts: Array<{ inlineData?: { data: string; mimeType: string } }> }> };
    expect(result).toContain("Transcribed text");
    expect(request.contents[0].parts).toContainEqual({ inlineData: { data: "aW1hZ2U=", mimeType: "image/jpeg" } });
  });

  it("maps image extraction permission errors to a friendly provider error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      error: { code: 403, status: "PERMISSION_DENIED", message: "Permission denied for this model." },
    }), { status: 403 })));
    await expect(createGeminiProvider("test-key").extractText({
      model: "gemini-4-hydrogen",
      images: [{ data: "aW1hZ2U=", mimeType: "image/jpeg", marker: "--- Image 1 ---" }],
    })).rejects.toMatchObject({
      message: "Gemini couldn't process the request (403): Permission denied for this model.",
      status: 403,
    });
  });

  it("reports empty image extraction responses", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ candidates: [{ finishReason: "STOP", content: { parts: [] } }] }), { status: 200 })));
    await expect(createGeminiProvider("test-key").extractText({
      model: "gemini-4-hydrogen",
      images: [{ data: "aW1hZ2U=", mimeType: "image/jpeg", marker: "--- Image 1 ---" }],
    })).rejects.toMatchObject({ message: expect.stringContaining("empty"), status: 502 });
  });
});
