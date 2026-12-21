import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ generateCards: vi.fn(), sourceWrites: [] as Array<Record<string, unknown>> }));

vi.mock("@/lib/session", () => ({
  getRequestSession: vi.fn().mockResolvedValue({ user: { id: "test-user" }, idToken: "test-token" }),
}));

vi.mock("@/lib/rate-limit", () => ({
  generationRateLimiter: { consume: vi.fn().mockReturnValue({ allowed: true, retryAfterMs: 0 }) },
}));

const document = (data: Record<string, unknown> = { content: "Test rules", isActive: true }) => ({
  exists: true,
  id: "default",
  data: () => data,
  get: vi.fn().mockResolvedValue({ exists: true, id: "default", data: () => data }),
  set: vi.fn().mockImplementation(async (value: Record<string, unknown>) => { mocks.sourceWrites.push(value); }),
  collection: () => collection(),
});
const collection = (path = "") => ({
  doc: (id = "default") => document(path.endsWith("/sources")
    ? { id, rawText: "The complete lecture source remains unchanged when cards use a selected excerpt.", deckId: "deck-1", createdAt: "2025-01-01T00:00:00.000Z" }
    : { content: "Test rules", isActive: true }),
  get: vi.fn().mockResolvedValue({ docs: [] }),
  where: () => ({ get: vi.fn().mockResolvedValue({ docs: [] }) }),
});

vi.mock("@/lib/firestore-rest", () => ({
  firestoreForToken: vi.fn(() => ({ collection })),
}));

class MockProviderError extends Error { constructor(message: string, public status?: number) { super(message); } }

vi.mock("@/lib/llm", () => ({
  ProviderError: MockProviderError,
  resolveCardGeneration: vi.fn(({ provider, model }: { provider?: "gemini" | "anthropic"; model?: string }) => ({
    provider: provider ?? "gemini",
    model: model ?? "gemini-3.5-flash-lite",
    client: { generateCards: mocks.generateCards },
  })),
}));

let post: (request: Request) => Promise<Response>;

beforeAll(async () => {
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  const route = await import("./route");
  post = route.POST;
});

beforeEach(() => {
  mocks.sourceWrites = [];
  mocks.generateCards.mockReset().mockImplementation(async ({ sourceText }: { sourceText: string }) => ({
    cards: [{
      ref: "k1",
      format: "cloze",
      clozeText: "Severe malaria causes {{c1::coma}}.",
      topic: "Infectious Diseases",
      specialty: "Internal Medicine",
      mainSection: "Internal Medicine",
      examAngle: "paper_2",
      lens: "classic_presentation",
      sourceQuote: sourceText.includes("Severe malaria")
        ? "Severe malaria causes coma"
        : "selected excerpt from the original lecture",
      needsVerification: false,
      verificationReason: null,
      extra: {
        whyItFits: "Coma is a severe malaria feature.",
        distractorComparison: null,
        mechanism: null,
      },
    }],
    recap: null,
  }));
});

describe("generate route providers", () => {
  it.each(["gemini", "anthropic"] as const)("returns lint-checked cards in %s mode", async (provider) => {
    const response = await post(new Request("http://localhost:3000/api/generate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "Severe malaria causes coma with metabolic acidosis and altered consciousness.", provider, model: provider === "gemini" ? "gemini-3.5-flash-lite" : "claude-sonnet-5-5" }),
    }));

    expect(response.status).toBe(200);
    const body = await response.json() as { cards: Array<{ lintFlags: string[]; status: string; deckId: string; mainSection: string; topic: string; boardIds: string[] }> };
    expect(body.cards).toHaveLength(1);
    expect(Array.isArray(body.cards[0].lintFlags)).toBe(true);
    expect(body.cards[0]).toMatchObject({
      status: "accepted",
      deckId: "inbox",
      mainSection: "Internal Medicine",
      topic: "Infectious Diseases",
      boardIds: [],
    });
  });

  it("preserves the full saved source when generating cards from a selected excerpt", async () => {
    const response = await post(new Request("http://localhost:3000/api/generate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sourceId: "source-1",
        deckId: "deck-1",
        text: "A selected excerpt from the original lecture that is long enough to make source-backed cards.",
      }),
    }));

    expect(response.status).toBe(200);
    expect(mocks.sourceWrites).toContainEqual(expect.objectContaining({
      id: "source-1",
      rawText: "The complete lecture source remains unchanged when cards use a selected excerpt.",
    }));
    expect(mocks.sourceWrites).toContainEqual(expect.objectContaining({
      deckId: "deck-1",
      status: "accepted",
    }));
  });

  it("saves follow-up cards to the source's deck when no deck is selected", async () => {
    const response = await post(new Request("http://localhost:3000/api/generate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sourceId: "source-1",
        text: "A selected excerpt from the original lecture that is long enough to make source-backed cards.",
      }),
    }));

    expect(response.status).toBe(200);
    const body = await response.json() as { cards: Array<{ deckId: string; status: string }> };
    expect(body.cards[0]).toMatchObject({ deckId: "deck-1", status: "accepted" });
  });

  it("preserves Gemini 400 status and sanitized friendly error text", async () => {
    mocks.generateCards.mockRejectedValue(new MockProviderError("Gemini couldn't process the request (400): Invalid JSON schema.", 400));
    const response = await post(new Request("http://localhost:3000/api/generate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "Severe malaria causes coma with metabolic acidosis and altered consciousness." }),
    }));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Gemini couldn't process the request (400): Invalid JSON schema." });
  });
});
