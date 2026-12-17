import { afterEach, describe, expect, it, vi } from "vitest";
import { createGeminiProvider, ProviderError } from "./gemini";

const input = {
  systemPrompt: "Return JSON cards",
  sourceText: "Severe malaria causes coma and acidosis.",
  model: "gemini-3.5-flash-lite",
};

afterEach(() => vi.unstubAllGlobals());

describe("Gemini REST adapter", () => {
  it("returns parsed JSON for a successful candidate", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      candidates: [{ finishReason: "STOP", content: { parts: [{ text: '{"cards":[]}' }] } }],
    }), { status: 200, headers: { "content-type": "application/json" } })));

    const result = await createGeminiProvider("test-key").generateCards(input);
    expect(result).toEqual({ cards: [] });
  });

  it("rejects malformed JSON", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      candidates: [{ finishReason: "STOP", content: { parts: [{ text: "not json" }] } }],
    }), { status: 200 })));

    await expect(createGeminiProvider("test-key").generateCards(input)).rejects.toMatchObject({ message: "Gemini returned malformed JSON", status: 502 });
  });

  it("maps 429 quota errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 429 })));
    await expect(createGeminiProvider("test-key").generateCards(input)).rejects.toBeInstanceOf(ProviderError);
    await expect(createGeminiProvider("test-key").generateCards(input)).rejects.toMatchObject({ message: "Generation limit reached, try again later" });
  });

  it("maps 403 permission errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 403 })));
    await expect(createGeminiProvider("test-key").generateCards(input)).rejects.toMatchObject({ message: "The server's Gemini key is not valid or its project is restricted" });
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
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 403 })));
    await expect(createGeminiProvider("test-key").extractText({
      model: "gemini-4-hydrogen",
      images: [{ data: "aW1hZ2U=", mimeType: "image/jpeg", marker: "--- Image 1 ---" }],
    })).rejects.toMatchObject({ message: expect.stringContaining("unavailable"), status: 403 });
  });

  it("reports empty image extraction responses", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ candidates: [{ finishReason: "STOP", content: { parts: [] } }] }), { status: 200 })));
    await expect(createGeminiProvider("test-key").extractText({
      model: "gemini-4-hydrogen",
      images: [{ data: "aW1hZ2U=", mimeType: "image/jpeg", marker: "--- Image 1 ---" }],
    })).rejects.toMatchObject({ message: expect.stringContaining("empty"), status: 502 });
  });
});
