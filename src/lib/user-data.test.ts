import { readFileSync } from "node:fs";
import Database from "better-sqlite3";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "@/lib/db/schema";
import { seedDatabase } from "@/lib/db";

vi.mock("server-only", () => ({}));

import {
  deleteCardForUser,
  deleteAccountData,
  deleteGoldForUser,
  deleteSourceForUser,
  exportAcceptedForUser,
  getWorkspaceForUser,
  OwnershipError,
  saveGoldForUser,
  saveWorkspaceForUser,
} from "@/lib/user-data";

const sqlite = new Database(":memory:");
sqlite.pragma("foreign_keys = ON");
sqlite.exec(readFileSync("drizzle/0000_auth_user_scope.sql", "utf8"));
const testDb = drizzle(sqlite, { schema });
const timestamp = new Date("2026-01-01T00:00:00.000Z");

beforeAll(async () => {
  await testDb.insert(schema.user).values([
    { id: "user-a", name: "User A", email: "a@example.test", emailVerified: false, image: null, createdAt: timestamp, updatedAt: timestamp },
    { id: "user-b", name: "User B", email: "b@example.test", emailVerified: false, image: null, createdAt: timestamp, updatedAt: timestamp },
  ]);
  await testDb.insert(schema.sources).values([
    { id: "source-a", userId: "user-a", title: "A source", rawText: "Private notes A", createdAt: timestamp.toISOString() },
    { id: "source-b", userId: "user-b", title: "B source", rawText: "Private notes B", createdAt: timestamp.toISOString() },
  ]);
  await testDb.insert(schema.cards).values([
    { id: "card-a", userId: "user-a", sourceId: "source-a", text: "A card has {{c1::answer}} in its context.", extra: "- A extra", paper: "P1", discipline: "Medicine", tags: '["alpha"]', sourceQuote: "A quote", needsVerification: false, verificationReason: null, status: "accepted", lintFlags: "[]", createdAt: timestamp.toISOString() },
    { id: "card-b", userId: "user-b", sourceId: "source-b", text: "B card secret has {{c1::answer}} in its context.", extra: "- B extra", paper: "P2", discipline: "Surgery", tags: '["beta"]', sourceQuote: "B quote", needsVerification: false, verificationReason: null, status: "accepted", lintFlags: "[]", createdAt: timestamp.toISOString() },
  ]);
  await testDb.insert(schema.goldExamples).values([
    { id: "gold-a", userId: "user-a", inputSnippet: "A input", cardText: "A gold", cardExtra: "A", note: "A note", createdAt: timestamp.toISOString() },
    { id: "gold-b", userId: "user-b", inputSnippet: "B secret input", cardText: "B secret card", cardExtra: "B", note: "B note", createdAt: timestamp.toISOString() },
  ]);
  await testDb.insert(schema.ruleSets).values([
    { id: "rules-a", userId: "user-a", name: "A rules", content: "A", isActive: true },
    { id: "rules-b", userId: "user-b", name: "B rules", content: "B", isActive: true },
  ]);
  await testDb.insert(schema.userSettings).values([
    { userId: "user-a", deckName: "Deck A", model: "claude-sonnet-5-5", reduceAnimations: false, privacyBannerDismissed: false, onboardingComplete: false },
    { userId: "user-b", deckName: "Deck B", model: "claude-haiku-5-5", reduceAnimations: false, privacyBannerDismissed: false, onboardingComplete: false },
  ]);
});

afterAll(() => sqlite.close());

describe("per-user data isolation", () => {
  it("only reads the caller's sources, cards, examples, and rules", async () => {
    const workspace = await getWorkspaceForUser("user-a", testDb);
    expect(workspace.sources.map((row) => row.id)).toEqual(["source-a"]);
    expect(workspace.cards.map((row) => row.id)).toEqual(["card-a"]);
    expect(workspace.goldExamples.map((row) => row.id)).toEqual(["gold-a"]);
    expect(workspace.ruleSets.map((row) => row.id)).toEqual(["rules-a"]);
    expect(JSON.stringify(workspace)).not.toContain("Private notes B");
    expect(JSON.stringify(workspace)).not.toContain("B secret");
  });

  it("cannot overwrite another user's source, card, or example", async () => {
    const workspaceB = await getWorkspaceForUser("user-b", testDb);
    const foreignSource = { ...workspaceB.sources[0], title: "A took this" };
    const foreignCard = { ...workspaceB.cards[0], text: "A took B's card", tags: JSON.stringify(workspaceB.cards[0].tags), lintFlags: JSON.stringify(workspaceB.cards[0].lintFlags) };
    await expect(saveWorkspaceForUser("user-a", [foreignSource], [], testDb)).rejects.toBeInstanceOf(OwnershipError);
    await expect(saveWorkspaceForUser("user-a", [], [foreignCard], testDb)).rejects.toBeInstanceOf(OwnershipError);
    await expect(saveWorkspaceForUser("user-a", [], [{ ...foreignCard, id: "card-a", sourceId: "source-b" }], testDb)).rejects.toBeInstanceOf(OwnershipError);
    await expect(saveGoldForUser("user-a", workspaceB.goldExamples[0], testDb)).rejects.toBeInstanceOf(OwnershipError);
    const after = await getWorkspaceForUser("user-b", testDb);
    expect(after.sources[0].title).toBe("B source");
    expect(after.cards[0].text).toContain("B card secret");
    expect(after.goldExamples[0].cardText).toBe("B secret card");
  });

  it("does not export another user's accepted cards", async () => {
    const exported = await exportAcceptedForUser("user-a", "Deck A", testDb);
    expect(exported).toContain("A card");
    expect(exported).not.toContain("B card secret");
  });

  it("cannot delete another user's sources, cards, or examples", async () => {
    expect(await deleteSourceForUser("user-a", "source-b", testDb)).toBe(false);
    expect(await deleteCardForUser("user-a", "card-b", testDb)).toBe(false);
    expect(await deleteGoldForUser("user-a", "gold-b", testDb)).toBe(false);
    const workspaceB = await getWorkspaceForUser("user-b", testDb);
    expect(workspaceB.sources).toHaveLength(1);
    expect(workspaceB.cards).toHaveLength(1);
    expect(workspaceB.goldExamples).toHaveLength(1);
  });

  it("backfills legacy rows to the first account and seeds each user's defaults", async () => {
    const legacyDb = new Database(":memory:");
    legacyDb.pragma("foreign_keys = ON");
    legacyDb.exec(readFileSync("drizzle/0000_auth_user_scope.sql", "utf8"));
    legacyDb.exec(`
      INSERT INTO user (id,name,email,email_verified,created_at,updated_at) VALUES
        ('first','First','first@example.test',0,100,100),
        ('second','Second','second@example.test',0,200,200);
      INSERT INTO sources (id,title,raw_text,created_at) VALUES ('legacy-source','Legacy','Legacy source content','2025-01-01');
      INSERT INTO gold_examples (id,input_snippet,card_text,card_extra,note,created_at) VALUES ('legacy-gold','Existing snippet','Existing card','Existing extra','Preserve me','2025-01-01');
      INSERT INTO rule_sets (id,name,content,is_active) VALUES ('legacy-rules','Existing rules','Keep these rules',1);
    `);

    seedDatabase("second", legacyDb);
    expect(legacyDb.prepare("SELECT user_id FROM sources WHERE id='legacy-source'").get()).toEqual({ user_id: null });
    seedDatabase("first", legacyDb);
    expect(legacyDb.prepare("SELECT user_id FROM sources WHERE id='legacy-source'").get()).toEqual({ user_id: "first" });
    expect(legacyDb.prepare("SELECT content FROM rule_sets WHERE id='legacy-rules'").get()).toEqual({ content: "Keep these rules" });
    expect(legacyDb.prepare("SELECT count(*) AS count FROM gold_examples WHERE user_id='first'").get()).toEqual({ count: 4 });

    seedDatabase("second", legacyDb);
    expect(legacyDb.prepare("SELECT count(*) AS count FROM gold_examples WHERE user_id='second'").get()).toEqual({ count: 3 });
    expect(legacyDb.prepare("SELECT count(*) AS count FROM user_settings").get()).toEqual({ count: 2 });
    legacyDb.close();
  });

  it("deletes one account's data without affecting another account", async () => {
    await deleteAccountData("user-a", testDb);
    expect(await testDb.select().from(schema.user).where((await import("drizzle-orm")).eq(schema.user.id, "user-a"))).toHaveLength(0);
    const workspaceB = await getWorkspaceForUser("user-b", testDb);
    expect(workspaceB.sources.map((row) => row.id)).toEqual(["source-b"]);
    expect(workspaceB.cards.map((row) => row.id)).toEqual(["card-b"]);
    expect(workspaceB.goldExamples.map((row) => row.id)).toEqual(["gold-b"]);
    expect(workspaceB.ruleSets.map((row) => row.id)).toEqual(["rules-b"]);
    expect(await testDb.select().from(schema.userSettings).where((await import("drizzle-orm")).eq(schema.userSettings.userId, "user-b"))).toHaveLength(1);
  });
});