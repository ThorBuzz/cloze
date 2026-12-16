import { describe, expect, it } from "vitest";
import { createRateLimiter } from "@/lib/rate-limit";

describe("generation rate limiter", () => {
  it("limits users independently and resets after the window", () => {
    let now = 0;
    const limiter = createRateLimiter(2, 1000, () => now);
    expect(limiter.consume("user-a").allowed).toBe(true);
    expect(limiter.consume("user-a").allowed).toBe(true);
    expect(limiter.consume("user-a").allowed).toBe(false);
    expect(limiter.consume("user-b").allowed).toBe(true);
    now = 1000;
    expect(limiter.consume("user-a").allowed).toBe(true);
  });
});