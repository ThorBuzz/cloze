import { describe, expect, it } from "vitest";
import { ProfileSchema } from "./schemas";

describe("ProfileSchema", () => {
  it("trims the display name and accepts a compressed JPEG avatar", () => {
    expect(ProfileSchema.parse({
      displayName: "  Alex  ",
      avatar: "data:image/jpeg;base64,AA==",
    })).toEqual({
      displayName: "Alex",
      avatar: "data:image/jpeg;base64,AA==",
    });
  });

  it("rejects blank names and unsupported or oversized avatar data", () => {
    expect(ProfileSchema.safeParse({ displayName: " ", avatar: null }).success).toBe(false);
    expect(ProfileSchema.safeParse({ displayName: "Alex", avatar: "https://example.com/photo.jpg" }).success).toBe(false);
    expect(ProfileSchema.safeParse({ displayName: "Alex", avatar: `data:image/jpeg;base64,${"A".repeat(180_000)}` }).success).toBe(false);
  });
});
