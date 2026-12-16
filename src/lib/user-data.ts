import "server-only";
import { firestore, firebaseAdminAuth } from "@/lib/firebase-admin";
import { exportAnki } from "@/lib/export";
import type { Card, GoldExample, Source } from "@/lib/schemas";

export class OwnershipError extends Error {
  constructor() { super("The requested record was not found."); this.name = "OwnershipError"; }
}

function userRef(userId: string) { return firestore.collection("users").doc(userId); }
function parseArray(value: unknown): string[] {
  if (Array.isArray(value)) return value as string[];
  if (typeof value === "string") { try { return JSON.parse(value) as string[]; } catch { return []; } }
  return [];
}

export async function getWorkspaceForUser(userId: string) {
  const ref = userRef(userId);
  const [sourcesSnap, cardsSnap, goldSnap, rulesSnap] = await Promise.all([
    ref.collection("sources").get(), ref.collection("cards").get(), ref.collection("goldExamples").get(), ref.collection("ruleSets").get(),
  ]);
  return {
    sources: sourcesSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() })) as Source[],
    cards: cardsSnap.docs.map((doc) => { const card = doc.data(); return { id: doc.id, ...card, tags: parseArray(card.tags), lintFlags: parseArray(card.lintFlags) }; }) as Card[],
    goldExamples: goldSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() })) as GoldExample[],
    ruleSets: rulesSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() })),
  };
}

export async function saveWorkspaceForUser(
  userId: string,
  userSources: Source[],
  userCards: Array<Omit<Card, "tags" | "lintFlags"> & { tags: string; lintFlags: string }>,
) {
  const ref = userRef(userId);
  const existingSources = await ref.collection("sources").get();
  const knownSourceIds = new Set(existingSources.docs.map((doc) => doc.id));
  for (const source of userSources) {
    if (!knownSourceIds.has(source.id) && source.id) knownSourceIds.add(source.id);
  }
  for (const source of userSources) await ref.collection("sources").doc(source.id).set(source, { merge: true });

  for (const card of userCards) {
    if (!knownSourceIds.has(card.sourceId)) throw new OwnershipError();
    await ref.collection("cards").doc(card.id).set(card, { merge: true });
  }
}

export async function listGoldForUser(userId: string) {
  const snapshot = await userRef(userId).collection("goldExamples").get();
  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })) as GoldExample[];
}

export async function saveGoldForUser(userId: string, example: GoldExample) {
  await userRef(userId).collection("goldExamples").doc(example.id).set(example, { merge: true });
}

export async function deleteGoldForUser(userId: string, id: string) {
  const ref = userRef(userId).collection("goldExamples").doc(id);
  if (!(await ref.get()).exists) return false;
  await ref.delete();
  return true;
}

export async function deleteCardForUser(userId: string, id: string) {
  const ref = userRef(userId).collection("cards").doc(id);
  if (!(await ref.get()).exists) return false;
  await ref.delete();
  return true;
}

export async function deleteSourceForUser(userId: string, id: string) {
  const ref = userRef(userId).collection("sources").doc(id);
  if (!(await ref.get()).exists) return false;
  const cards = await userRef(userId).collection("cards").where("sourceId", "==", id).get();
  const batch = firestore.batch();
  cards.docs.forEach((doc) => batch.delete(doc.ref));
  batch.delete(ref);
  await batch.commit();
  return true;
}

export async function exportAcceptedForUser(userId: string, deckName: string) {
  const snapshot = await userRef(userId).collection("cards").where("status", "==", "accepted").get();
  const accepted = snapshot.docs.map((doc) => { const card = doc.data(); return { id: doc.id, ...card, tags: parseArray(card.tags), lintFlags: parseArray(card.lintFlags) }; }) as Card[];
  return exportAnki(accepted, deckName);
}

export async function deleteAccountData(userId: string) {
  await firestore.recursiveDelete(userRef(userId));
  await firebaseAdminAuth.deleteUser(userId);
}