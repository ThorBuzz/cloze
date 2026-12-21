import { beforeAll, describe, expect, it, vi } from "vitest";

let protectedHandlers: Array<(request: Request) => Promise<Response>>;

beforeAll(async () => {
  vi.stubEnv("FIREBASE_PROJECT_ID", "demo-clozeforge");
  const [workspace, gold, rules, settings, generate, extract, account, sources, profile] = await Promise.all([
    import("./workspace/route"),
    import("./gold/route"),
    import("./rules/route"),
    import("./settings/route"),
    import("./generate/route"),
    import("./extract/route"),
    import("./account/route"),
    import("./sources/route"),
    import("./profile/route"),
  ]);
  protectedHandlers = [
    workspace.GET,
    workspace.PUT,
    gold.GET,
    gold.POST,
    gold.DELETE,
    rules.GET,
    rules.PUT,
    settings.GET,
    settings.PUT,
    profile.GET,
    profile.PUT,
    generate.POST,
    extract.POST,
    account.DELETE,
    (request) => sources.DELETE(request, { params: Promise.resolve({ id: "test-source" }) }),
  ];
});

describe("protected API boundary", () => {
  it("returns 401 before reading data or request bodies when unauthenticated", async () => {
    for (const handler of protectedHandlers) {
      const response = await handler(new Request("http://localhost:3000/api/protected", { method: "POST" }));
      expect(response.status).toBe(401);
    }
  });
});