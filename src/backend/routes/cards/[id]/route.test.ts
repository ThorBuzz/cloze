import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getRequestSession: vi.fn(),
  deleteCardForUser: vi.fn(),
}));

vi.mock("@/lib/session", () => ({ getRequestSession: mocks.getRequestSession }));
vi.mock("@/lib/user-data", () => ({ deleteCardForUser: mocks.deleteCardForUser }));

let remove: (request: Request, context: { params: Promise<{ id: string }> }) => Promise<Response>;

beforeAll(async () => {
  const route = await import("./route");
  remove = route.DELETE;
});

beforeEach(() => {
  mocks.getRequestSession.mockReset().mockResolvedValue({
    user: { id: "test-user" },
    idToken: "test-token",
  });
  mocks.deleteCardForUser.mockReset().mockResolvedValue(true);
});

describe("card deletion route", () => {
  it("requires authentication", async () => {
    mocks.getRequestSession.mockResolvedValue(null);

    const response = await remove(new Request("http://localhost/api/cards/card-1", { method: "DELETE" }), {
      params: Promise.resolve({ id: "card-1" }),
    });

    expect(response.status).toBe(401);
    expect(mocks.deleteCardForUser).not.toHaveBeenCalled();
  });

  it("deletes only the authenticated user's card", async () => {
    const response = await remove(new Request("http://localhost/api/cards/card-1", { method: "DELETE" }), {
      params: Promise.resolve({ id: "card-1" }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deleted: true });
    expect(mocks.deleteCardForUser).toHaveBeenCalledWith("test-user", "card-1", "test-token");
  });

  it("returns not found when the card does not exist", async () => {
    mocks.deleteCardForUser.mockResolvedValue(false);

    const response = await remove(new Request("http://localhost/api/cards/missing", { method: "DELETE" }), {
      params: Promise.resolve({ id: "missing" }),
    });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Card not found." });
  });
});
