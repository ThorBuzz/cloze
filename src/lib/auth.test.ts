import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "@/lib/db/schema";

vi.mock("server-only", () => ({}));

const testSqlite = new Database(":memory:");
testSqlite.pragma("foreign_keys = ON");
testSqlite.exec(readFileSync("drizzle/0000_auth_user_scope.sql", "utf8"));
const testDb = drizzle(testSqlite, { schema });
let authInstance: Awaited<ReturnType<typeof createTestAuth>>;
let defaultSqlite: Database.Database;

async function createTestAuth() {
  const { createAuth } = await import("@/lib/auth");
  const { seedDatabase } = await import("@/lib/db");
  return createAuth(testDb, (userId) => seedDatabase(userId, testSqlite));
}

beforeAll(async () => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-only-better-auth-secret-32-characters-minimum");
  vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
  vi.stubEnv("CLOZEFORGE_DB_PATH", ":memory:");
  vi.stubEnv("ALLOW_SIGNUP", "true");
  authInstance = await createTestAuth();
  defaultSqlite = (await import("@/lib/db")).sqlite;
});

afterAll(() => {
  testSqlite.close();
  defaultSqlite?.close();
  vi.unstubAllEnvs();
});

describe("Better Auth email/password", () => {
  it("creates a session, hashes the password, and provisions user data", async () => {
    const response = await authInstance.handler(new Request("http://localhost:3000/api/auth/sign-up/email", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3000" },
      body: JSON.stringify({ name: "Test User", email: "test@example.test", password: "secure-password-123" }),
    }));
    expect(response.status).toBe(200);
    const body = await response.json() as { user: { id: string; email: string }; token?: string };
    expect(body.user.email).toBe("test@example.test");
    expect(body.token).toBeTruthy();

    const storedPassword = testSqlite.prepare("SELECT password FROM account WHERE user_id = ?").get(body.user.id) as { password: string };
    expect(storedPassword.password).not.toBe("secure-password-123");

    const [settings] = await testDb.select().from(schema.userSettings).where((await import("drizzle-orm")).eq(schema.userSettings.userId, body.user.id));
    expect(settings?.onboardingComplete).toBe(false);
    expect(await testDb.select().from(schema.goldExamples).where((await import("drizzle-orm")).eq(schema.goldExamples.userId, body.user.id))).toHaveLength(3);
    expect(await testDb.select().from(schema.ruleSets).where((await import("drizzle-orm")).eq(schema.ruleSets.userId, body.user.id))).toHaveLength(1);

    const cookie = response.headers.get("set-cookie");
    expect(cookie).toContain("better-auth");
    const session = await authInstance.api.getSession({ headers: new Headers({ cookie: cookie ?? "" }) });
    expect(session?.user.id).toBe(body.user.id);
  });

  it("rejects sign-up when ALLOW_SIGNUP is false", async () => {
    vi.stubEnv("ALLOW_SIGNUP", "false");
    const response = await authInstance.handler(new Request("http://localhost:3000/api/auth/sign-up/email", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3000" },
      body: JSON.stringify({ name: "Blocked User", email: "blocked@example.test", password: "secure-password-456" }),
    }));
    expect(response.status).toBe(403);
    expect(testSqlite.prepare("SELECT count(*) AS count FROM user WHERE email = ?").get("blocked@example.test")).toEqual({ count: 0 });
  });
});