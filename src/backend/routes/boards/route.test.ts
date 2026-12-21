import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getRequestSession: vi.fn(),
  boards: new Map<string, Record<string, unknown>>(),
  cards: new Map<string, Record<string, unknown>>(),
}));

vi.mock("@/lib/session", () => ({ getRequestSession: mocks.getRequestSession }));
vi.mock("@/lib/firestore-rest", () => ({
  firestoreForToken: vi.fn(() => ({
    collection: (path: string) => {
      const records = path.endsWith("/boards") ? mocks.boards : mocks.cards;
      return {
        doc: (id: string) => ({
          get: async () => snapshot(id, records.get(id), records),
          set: async (value: Record<string, unknown>) => {
            records.set(id, { ...records.get(id), ...value });
          },
          delete: async () => { records.delete(id); },
        }),
        get: async () => ({ docs: [...records.entries()].map(([id, value]) => snapshot(id, value, records)) }),
      };
    },
  })),
}));

function snapshot(id: string, value: Record<string, unknown> | undefined, records: Map<string, Record<string, unknown>>) {
  return {
    id,
    exists: Boolean(value),
    data: () => value,
    get: (field: string) => value?.[field],
    set: async (changes: Record<string, unknown>) => {
      records.set(id, { ...records.get(id), ...changes });
    },
  };
}

let create: (request: Request) => Promise<Response>;
let update: (request: Request, context: { params: Promise<{ id: string }> }) => Promise<Response>;
let remove: (request: Request, context: { params: Promise<{ id: string }> }) => Promise<Response>;

beforeAll(async () => {
  const collectionRoute = await import("./route");
  const itemRoute = await import("./[id]/route");
  create = collectionRoute.POST;
  update = itemRoute.PUT;
  remove = itemRoute.DELETE;
});

beforeEach(() => {
  mocks.getRequestSession.mockReset().mockResolvedValue({
    user: { id: "test-user" },
    idToken: "test-token",
  });
  mocks.boards.clear();
  mocks.cards.clear();
});

function request(path: string, method: string, body?: Record<string, unknown>) {
  return new Request(`http://localhost/api${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
}

describe("card boards", () => {
  it("creates a named board in the signed-in user's collection", async () => {
    const response = await create(request("/boards", "POST", { name: "Cardiology" }));

    expect(response.status).toBe(201);
    const board = await response.json() as { id: string; name: string };
    expect(board).toMatchObject({ name: "Cardiology", description: null });
    expect(mocks.boards.get(board.id)).toMatchObject({ name: "Cardiology" });
  });

  it("adds and removes a card's board membership", async () => {
    mocks.boards.set("board-1", { id: "board-1", name: "Cardiology" });
    mocks.cards.set("card-1", { id: "card-1", boardIds: [] });

    const addResponse = await update(request("/boards/board-1", "PUT", {
      membership: { cardId: "card-1", action: "add" },
    }), { params: Promise.resolve({ id: "board-1" }) });
    expect(addResponse.status).toBe(200);
    expect(mocks.cards.get("card-1")?.boardIds).toEqual(["board-1"]);

    const removeResponse = await update(request("/boards/board-1", "PUT", {
      membership: { cardId: "card-1", action: "remove" },
    }), { params: Promise.resolve({ id: "board-1" }) });
    expect(removeResponse.status).toBe(200);
    expect(mocks.cards.get("card-1")?.boardIds).toEqual([]);
  });

  it("removes board memberships without deleting cards when a board is deleted", async () => {
    mocks.boards.set("board-1", { id: "board-1", name: "Cardiology" });
    mocks.cards.set("card-1", { id: "card-1", boardIds: ["board-1", "board-2"] });

    const response = await remove(request("/boards/board-1", "DELETE"), {
      params: Promise.resolve({ id: "board-1" }),
    });

    expect(response.status).toBe(200);
    expect(mocks.boards.has("board-1")).toBe(false);
    expect(mocks.cards.get("card-1")).toMatchObject({ id: "card-1", boardIds: ["board-2"] });
  });

  it("does not add cards that do not belong to the user", async () => {
    mocks.boards.set("board-1", { id: "board-1", name: "Cardiology" });

    const response = await update(request("/boards/board-1", "PUT", {
      membership: { cardId: "other-user-card", action: "add" },
    }), { params: Promise.resolve({ id: "board-1" }) });

    expect(response.status).toBe(404);
  });
});
