import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  set: vi.fn(),
}));

vi.mock("@/lib/firestore-rest", () => ({
  firestoreForToken: () => ({
    collection: () => ({
      doc: () => ({ get: mocks.get, set: mocks.set }),
    }),
  }),
}));

import { defaultRules, ensureDefaultRules } from "@/lib/db";

describe("default generation rules", () => {
  beforeEach(() => {
    mocks.get.mockReset();
    mocks.set.mockReset().mockResolvedValue(undefined);
  });

  it("creates and returns defaults when an account has no rules document", async () => {
    mocks.get.mockResolvedValue({ exists: false, id: "default", data: () => undefined });

    const rules = await ensureDefaultRules("user-1", "token");

    expect(rules.content).toBe(defaultRules);
    expect(mocks.set).toHaveBeenCalledWith(expect.objectContaining({ content: defaultRules }), { merge: true });
  });

  it("repairs an existing rules document with empty content", async () => {
    mocks.get.mockResolvedValue({ exists: true, id: "default", data: () => ({ content: "  " }) });

    const rules = await ensureDefaultRules("user-1", "token");

    expect(rules.content).toBe(defaultRules);
    expect(mocks.set).toHaveBeenCalledWith(expect.objectContaining({ content: defaultRules }), { merge: true });
  });

  it("preserves configured account rules", async () => {
    const existing = { content: "Use concise cards.", name: "Custom rules" };
    mocks.get.mockResolvedValue({ exists: true, id: "default", data: () => existing });

    const rules = await ensureDefaultRules("user-1", "token");

    expect(rules).toEqual({ id: "default", ...existing });
    expect(mocks.set).not.toHaveBeenCalled();
  });
});
