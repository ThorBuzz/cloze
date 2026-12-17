import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getRequestSession: vi.fn(),
  consume: vi.fn(),
  extractText: vi.fn(),
}));

vi.mock("@/lib/session", () => ({ getRequestSession: mocks.getRequestSession }));
vi.mock("@/lib/rate-limit", () => ({ extractionRateLimiter: { consume: mocks.consume } }));
vi.mock("@/lib/llm/gemini", () => ({
  ProviderError: class ProviderError extends Error { constructor(message: string, public status?: number) { super(message); } },
  createGeminiProvider: () => ({ extractText: mocks.extractText }),
}));

let post: (request: Request) => Promise<Response>;

beforeEach(async () => {
  mocks.getRequestSession.mockReset();
  mocks.consume.mockReset();
  mocks.extractText.mockReset();
  mocks.getRequestSession.mockResolvedValue({ user: { id: "test-user" }, idToken: "test-token" });
  mocks.consume.mockReturnValue({ allowed: true, retryAfterMs: 0 });
  mocks.extractText.mockResolvedValue("--- Page 1 ---\nTranscribed words");
  post = (await import("./route")).POST;
});

function makeRequest(form: FormData) {
  return new Request("http://localhost:3000/api/extract", { method: "POST", body: form });
}

describe("POST /api/extract", () => {
  it("requires authentication", async () => {
    mocks.getRequestSession.mockResolvedValue(null);
    const response = await post(new Request("http://localhost:3000/api/extract", { method: "POST" }));
    expect(response.status).toBe(401);
  });

  it("enforces the separate extraction rate limit", async () => {
    mocks.consume.mockReturnValue({ allowed: false, retryAfterMs: 5000 });
    const response = await post(new Request("http://localhost:3000/api/extract", { method: "POST" }));
    expect(response.status).toBe(429);
  });

  it("rejects requests exceeding the hard request-size cap", async () => {
    const body = new Uint8Array(8 * 1024 * 1024 + 1);
    const response = await post(new Request("http://localhost:3000/api/extract", {
      method: "POST",
      headers: { "content-type": "multipart/form-data; boundary=unused", "content-length": String(body.byteLength) },
      body,
    }));
    expect(response.status).toBe(413);
  });

  it("returns marker-addressed text for a valid optimized image", async () => {
    const form = new FormData();
    form.set("image-0", new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0x00])], { type: "image/jpeg" }), "image-0.jpg");
    form.set("metadata", JSON.stringify({ images: [{ field: "image-0", marker: "--- Page 1 ---" }] }));
    const response = await post(makeRequest(form));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ results: [{ marker: "--- Page 1 ---", text: "Transcribed words" }] });
  });
});
