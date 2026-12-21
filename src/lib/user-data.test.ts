import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  collections: {
    sources: [] as Array<{ id: string; data: () => Record<string, unknown> }>,
    cards: [] as Array<{ id: string; data: () => Record<string, unknown> }>,
    goldExamples: [] as Array<{ id: string; data: () => Record<string, unknown> }>,
    ruleSets: [] as Array<{ id: string; data: () => Record<string, unknown> }>,
  },
}));

vi.mock("@/lib/firestore-rest", () => ({
  firestoreForToken: vi.fn(() => ({
    collection: () => ({
      doc: () => ({
        collection: (name: keyof typeof mocks.collections) => ({
          get: async () => ({ docs: mocks.collections[name] }),
        }),
      }),
    }),
  })),
}));

import { getWorkspaceForUser, OwnershipError } from "@/lib/user-data";

beforeEach(() => {
  mocks.collections.sources = [];
  mocks.collections.cards = [];
  mocks.collections.goldExamples = [];
  mocks.collections.ruleSets = [];
});

describe("Firestore workspace errors", () => {
  it("describes an inaccessible record", () => {
    const error = new OwnershipError();
    expect(error.message).toBe("The requested record was not found.");
  });

  it("fills categorization and board defaults for older cards", async () => {
    mocks.collections.cards = [{
      id: "legacy-card",
      data: () => ({ discipline: "Medicine", tags: ["Cardiology"], boardIds: ["board-1"] }),
    }];

    const workspace = await getWorkspaceForUser("user-1", "token");

    expect(workspace.cards[0]).toMatchObject({
      id: "legacy-card",
      mainSection: "Internal Medicine",
      topic: "Cardiology",
      boardIds: ["board-1"],
    });
  });
});
