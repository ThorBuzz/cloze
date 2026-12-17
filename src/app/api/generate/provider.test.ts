import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({ generateCards: vi.fn() }));

vi.mock("@/lib/session", () => ({
  getRequestSession: vi.fn().mockResolvedValue({ user: { id: "test-user" }, idToken: "test-token" }),
}));

vi.mock("@/lib/rate-limit", () => ({
  generationRateLimiter: { consume: vi.fn().mockReturnValue({ allowed: true, retryAfterMs: 0 }) },
}));

const document = (exists = false) => ({ exists, id: "default", data: () => ({ content: "Test rules", isActive: true }), get: vi.fn().mockResolvedValue({ exists, id: "default", data: () => ({ content: "Test rules", isActive: true }) }), set: vi.fn().mockResolvedValue(undefined), collection: () => collection() });
const collection = () => ({ doc: () => document(true), get: vi.fn().mockResolvedValue({ docs: [] }), where: () => ({ get: vi.fn().mockResolvedValue({ docs: [] }) }) });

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
  mocks.generateCards.mockReset().mockResolvedValue({ cards: [{
    text: "Severe malaria causes {{c1::coma}}.",
    extra: "- Supports diagnosis",
    paper: "P2",
    discipline: "Medicine",
    tags: ["malaria"],
    sourceQuote: "Severe malaria causes coma.",
    needsVerification: false,
    verificationReason: null,
  }] });
});

describe("generate route providers", () => {
  it.each(["gemini", "anthropic"] as const)("returns lint-checked cards in %s mode", async (provider) => {
    const response = await post(new Request("http://localhost:3000/api/generate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "Severe malaria causes coma with metabolic acidosis and altered consciousness.", provider, model: provider === "gemini" ? "gemini-3.5-flash-lite" : "claude-sonnet-5-5" }),
    }));

    expect(response.status).toBe(200);
    const body = await response.json() as { cards: Array<{ lintFlags: string[] }> };
    expect(body.cards).toHaveLength(1);
    expect(Array.isArray(body.cards[0].lintFlags)).toBe(true);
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
