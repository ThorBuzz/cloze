import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { cards, goldExamples, ruleSets, sources, user, userSettings } from "@/lib/db/schema";
import { exportAnki } from "@/lib/export";
import type { Card, GoldExample, Source } from "@/lib/schemas";

type Database = typeof db;

export class OwnershipError extends Error {
  constructor() {
    super("The requested record was not found.");
    this.name = "OwnershipError";
  }
}

export async function getWorkspaceForUser(userId: string, database: Database = db) {
  const [userSources, userCards, userGold, userRules] = await Promise.all([
    database.select().from(sources).where(eq(sources.userId, userId)),
    database.select().from(cards).where(eq(cards.userId, userId)),
    database.select().from(goldExamples).where(eq(goldExamples.userId, userId)),
    database.select().from(ruleSets).where(eq(ruleSets.userId, userId)),
  ]);
  return {
    sources: userSources,
    cards: userCards.map((card) => ({
      ...card,
      tags: JSON.parse(card.tags) as string[],
      lintFlags: JSON.parse(card.lintFlags) as string[],
    })),
    goldExamples: userGold,
    ruleSets: userRules,
  };
}

export async function saveWorkspaceForUser(
  userId: string,
  userSources: Source[],
  userCards: Array<Omit<Card, "tags" | "lintFlags"> & { tags: string; lintFlags: string }>,
  database: Database = db,
) {
  for (const source of userSources) {
    const [existing] = await database.select({ userId: sources.userId }).from(sources).where(eq(sources.id, source.id)).limit(1);
    if (existing && existing.userId !== userId) throw new OwnershipError();
  }
  for (const card of userCards) {
    const [existing] = await database.select({ userId: cards.userId }).from(cards).where(eq(cards.id, card.id)).limit(1);
    if (existing && existing.userId !== userId) throw new OwnershipError();
  }
  for (const source of userSources) {
    const where = and(eq(sources.id, source.id), eq(sources.userId, userId));
    const [existing] = await database.select({ id: sources.id }).from(sources).where(where).limit(1);
    if (existing) await database.update(sources).set(source).where(where);
    else await database.insert(sources).values({ ...source, userId });
  }
  const ownedSourceIds = new Set((await database.select({ id: sources.id }).from(sources).where(eq(sources.userId, userId))).map((source) => source.id));
  for (const card of userCards) {
    if (!ownedSourceIds.has(card.sourceId)) throw new OwnershipError();
    const where = and(eq(cards.id, card.id), eq(cards.userId, userId));
    const [existing] = await database.select({ id: cards.id }).from(cards).where(where).limit(1);
    if (existing) await database.update(cards).set({ ...card, userId }).where(where);
    else await database.insert(cards).values({ ...card, userId });
  }
}

export async function listGoldForUser(userId: string, database: Database = db) {
  return database.select().from(goldExamples).where(eq(goldExamples.userId, userId));
}

export async function saveGoldForUser(userId: string, example: GoldExample, database: Database = db) {
  const [existing] = await database.select({ userId: goldExamples.userId }).from(goldExamples)
    .where(eq(goldExamples.id, example.id)).limit(1);
  if (existing && existing.userId !== userId) throw new OwnershipError();
  if (existing) {
    await database.update(goldExamples).set(example).where(and(eq(goldExamples.id, example.id), eq(goldExamples.userId, userId)));
  } else {
    await database.insert(goldExamples).values({ ...example, userId });
  }
}

export async function deleteGoldForUser(userId: string, id: string, database: Database = db) {
  const result = await database.delete(goldExamples).where(and(eq(goldExamples.id, id), eq(goldExamples.userId, userId)));
  return result.changes > 0;
}

export async function deleteCardForUser(userId: string, id: string, database: Database = db) {
  const result = await database.delete(cards).where(and(eq(cards.id, id), eq(cards.userId, userId)));
  return result.changes > 0;
}

export async function deleteSourceForUser(userId: string, id: string, database: Database = db) {
  const [ownedSource] = await database.select({ id: sources.id }).from(sources)
    .where(and(eq(sources.id, id), eq(sources.userId, userId))).limit(1);
  if (!ownedSource) return false;
  await database.delete(cards).where(and(eq(cards.sourceId, id), eq(cards.userId, userId)));
  const result = await database.delete(sources).where(and(eq(sources.id, id), eq(sources.userId, userId)));
  return result.changes > 0;
}

export async function exportAcceptedForUser(userId: string, deckName: string, database: Database = db) {
  const rows = await database.select().from(cards)
    .where(and(eq(cards.userId, userId), eq(cards.status, "accepted")));
  const accepted: Card[] = rows.map((card) => ({
    ...card,
    tags: JSON.parse(card.tags) as string[],
    lintFlags: JSON.parse(card.lintFlags) as string[],
  }));
  return exportAnki(accepted, deckName);
}

export async function deleteAccountData(userId: string, database: Database = db) {
  database.transaction((tx) => {
    tx.delete(cards).where(eq(cards.userId, userId)).run();
    tx.delete(sources).where(eq(sources.userId, userId)).run();
    tx.delete(goldExamples).where(eq(goldExamples.userId, userId)).run();
    tx.delete(ruleSets).where(eq(ruleSets.userId, userId)).run();
    tx.delete(userSettings).where(eq(userSettings.userId, userId)).run();
    tx.delete(user).where(eq(user.id, userId)).run();
  });
}