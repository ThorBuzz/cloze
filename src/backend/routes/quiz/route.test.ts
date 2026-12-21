import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  generateJson: vi.fn(),
  sourceExists: true,
  sourceData: {} as Record<string, unknown>,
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
      }),
    }),
  })),
}));

vi.mock("@/lib/llm", () => ({
  ProviderError: class ProviderError extends Error { constructor(message: string, public status?: number) { super(message); } },
  resolveCardGeneration: vi.fn(() => ({ provider: "gemini", model: "gemini-3.5-flash-lite", client: { generateJson: mocks.generateJson } })),
}));

let post: (request: Request) => Promise<Response>;

const sourceQuote = "The heart pumps blood through the systemic and pulmonary circulations.";
const studyGuide = {
  sections: [{
    id: "section-1",
    title: "Cardiac function",
    summary: "This section explains the heart's function.",
    sourceQuote,
    sourceReference: "Slide 2",
    takeaways: ["The heart pumps blood."],
  }],
  highlights: [{
    id: "highlight-1",
    sectionId: "section-1",
    text: sourceQuote,
    rationale: "This is the central function described.",
    sourceQuote,
    sourceReference: "Slide 2",
    enabled: true,
  }],
  createdAt: "2025-01-01T00:00:00.000Z",
};

beforeAll(async () => {
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  const route = await import("./route");
  post = route.POST;
});

beforeEach(() => {
  mocks.sourceExists = true;
  mocks.sourceData = { rawText: sourceQuote, studyGuide };
  mocks.generateJson.mockReset().mockResolvedValue({
    questions: [0, 1, 2].map((index) => ({
      question: `Which statement describes cardiac function ${index + 1}?`,
      choices: ["Pumps blood", "Creates oxygen", "Stores glucose"],
      answerIndex: 0,
      explanation: "The lecture states this directly.",
      sourceQuote,
    })),
  });
});

function request(highlightIds: string[]) {
  return new Request("http://localhost:3000/api/quiz", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ sourceId: "source-1", highlightIds }),
  });
}

describe("quiz route", () => {
  it("returns source-verified questions and reference locations without saving attempts", async () => {
    const response = await post(request(["highlight-1"]));

    expect(response.status).toBe(200);
    const body = await response.json() as { questions: Array<{ sourceReference: string | null }> };
    expect(body.questions).toHaveLength(3);
    expect(body.questions[0].sourceReference).toBe("Slide 2");
  });

  it("rejects highlights that are not enabled in the saved guide", async () => {
    mocks.sourceData = {
      rawText: sourceQuote,
      studyGuide: { ...studyGuide, highlights: [{ ...studyGuide.highlights[0], enabled: false }] },
    };
    const response = await post(request(["highlight-1"]));
    expect(response.status).toBe(400);
    expect(mocks.generateJson).not.toHaveBeenCalled();
  });
});
