import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

let protectedHandlers: Array<(request: Request) => Promise<Response>>;

beforeAll(async () => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-only-better-auth-secret-32-characters-minimum");
  vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
  vi.stubEnv("CLOZEFORGE_DB_PATH", ":memory:");
  const [workspace, gold, rules, settings, generate, extract, account] = await Promise.all([
    import("@/app/api/workspace/route"),
    import("@/app/api/gold/route"),
    import("@/app/api/rules/route"),
    import("@/app/api/settings/route"),
    import("@/app/api/generate/route"),
    import("@/app/api/extract/route"),
    import("@/app/api/account/route"),
  ]);
  protectedHandlers = [workspace.GET, workspace.PUT, gold.GET, gold.POST, gold.DELETE, rules.GET, rules.PUT, settings.GET, settings.PUT, generate.POST, extract.POST, account.DELETE];
});

describe("protected API boundary", () => {
  it("returns 401 before reading data or request bodies when unauthenticated", async () => {
    for (const handler of protectedHandlers) {
      const response = await handler(new Request("http://localhost:3000/api/protected", { method: "POST" }));
      expect(response.status).toBe(401);
    }
  });
});