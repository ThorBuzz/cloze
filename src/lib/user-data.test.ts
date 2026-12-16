import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/firebase-admin", () => ({ firestore: {}, firebaseAdminAuth: {} }));

import { OwnershipError } from "@/lib/user-data";

describe("Firestore workspace errors", () => {
  it("describes an inaccessible record", () => {
    const error = new OwnershipError();
    expect(error.message).toBe("The requested record was not found.");
  });
});
