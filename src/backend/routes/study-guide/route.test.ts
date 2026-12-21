import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  generateJson: vi.fn(),
  sourceExists: false,
  sourceData: {} as Record<string, unknown>,
  sourceSet: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  getRequestSession: vi.fn().mockResolvedValue({ user: { id: "test-user" }, idToken: "test-token" }),
}));

vi.mock("@/lib/rate-limit", () => ({
  generationRateLimiter: { consume: vi.fn().mockReturnValue({ allowed: true, retryAfterMs: 0 }) },
}));

vi.mock("@/lib/firestore-rest", () => ({
  firestoreForToken: vi.fn(() => ({
    collection: () => ({
      doc: () => ({
        get: vi.fn().mockImplementation(async () => ({
          exists: mocks.sourceExists,
          data: () => mocks.sourceData,
        })),
        set: mocks.sourceSet,
      }),
    }),
  })),
}));

vi.mock("@/lib/llm", () => ({
  ProviderError: class ProviderError extends Error { constructor(message: string, public status?: number) { super(message); } },
  resolveCardGeneration: vi.fn(() => ({ provider: "gemini", model: "gemini-3.5-flash-lite", client: { generateJson: mocks.generateJson } })),
}));

let post: (request: Request) => Promise<Response>;

beforeAll(async () => {
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  const route = await import("./route");
  post = route.POST;
});

beforeEach(() => {
  mocks.sourceExists = false;
  mocks.sourceData = {};
  mocks.sourceSet.mockReset().mockResolvedValue(undefined);
  mocks.generateJson.mockReset().mockResolvedValue({
    sections: [{
      title: "Cardiac output",
      summary: "The lecture defines cardiac output and its determinants.",
      sourceQuote: "--- Slide 4 --- Cardiac output equals heart rate multiplied by stroke volume.",
      takeaways: ["Cardiac output equals heart rate multiplied by stroke volume."],
    }],
    highlights: [{
      sectionTitle: "Cardiac output",
      text: "Cardiac output equals heart rate multiplied by stroke volume.",
      rationale: "This relationship is used to explain later concepts.",
      sourceQuote: "Cardiac output equals heart rate multiplied by stroke volume.",
    }],
  });
});

function request(body: Record<string, unknown>) {
  return new Request("http://localhost:3000/api/study-guide", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("study guide route", () => {
  it("persists a validated guide with source references and preserves saved source text", async () => {
    mocks.sourceExists = true;
    mocks.sourceData = { rawText: "Original full lecture text.", deckId: "deck-1", createdAt: "2025-01-01T00:00:00.000Z" };
    const response = await post(request({
      sourceId: "source-1",
      title: "Cardiac output",
      text: "--- Slide 4 --- Cardiac output equals heart rate multiplied by stroke volume.",
    }));

    expect(response.status).toBe(200);
    const body = await response.json() as { sourceId: string; studyGuide: { sections: Array<{ sourceReference: string | null }>; highlights: Array<{ enabled: boolean; sourceReference: string | null }> } };
    expect(body.sourceId).toBe("source-1");
    expect(body.studyGuide.sections[0].sourceReference).toBe("Slide 4");
    expect(body.studyGuide.highlights[0]).toMatchObject({ enabled: true, sourceReference: "Slide 4" });
    expect(mocks.sourceSet).toHaveBeenCalledWith(expect.objectContaining({
      rawText: "Original full lecture text.",
      deckId: "deck-1",
      studyGuide: body.studyGuide,
    }), { merge: true });
  });

  it("does not save a guide when generated quotes are not in the source", async () => {
    mocks.generateJson.mockResolvedValue({
      sections: [{
        title: "Unsupported",
        summary: "Unsupported summary.",
        sourceQuote: "A statement that does not appear in the lecture.",
        takeaways: ["Unsupported takeaway."],
      }],
      highlights: [],
    });
    const response = await post(request({
      title: "Lecture",
      text: "This is a sufficiently long lecture source to pass request validation.",
    }));

    expect(response.status).toBe(502);
    expect(mocks.generateJson).toHaveBeenCalledTimes(2);
    expect(mocks.sourceSet).not.toHaveBeenCalled();
  });
});
