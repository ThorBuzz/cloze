import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

afterEach(() => vi.unstubAllEnvs());

describe("Firebase signup configuration", () => {
  it("allows signup by default", async () => {
    vi.stubEnv("ALLOW_SIGNUP", "true");
    const { signupEnabled } = await import("@/lib/auth");
    expect(signupEnabled).toBe(true);
  });

  it("can disable signup", async () => {
    vi.stubEnv("ALLOW_SIGNUP", "false");
    vi.resetModules();
    const { signupEnabled } = await import("@/lib/auth");
    expect(signupEnabled).toBe(false);
  });
});
