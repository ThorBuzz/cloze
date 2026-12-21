import { firestoreForToken } from "@/lib/firestore-rest";
import { exportAnki } from "@/lib/export";
import { CardMainSectionSchema, type Card, type GoldExample, type Source } from "@/lib/schemas";

export class OwnershipError extends Error {
  constructor() { super("The requested record was not found."); this.name = "OwnershipError"; }
}

function userRef(userId: string, idToken: string) { return firestoreForToken(idToken).collection("users").doc(userId); }
function parseArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string");
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
    } catch {
      return [];
    }
  }
  return [];
}

function legacyMainSection(discipline: unknown) {
  const sections: Record<string, string> = {
    Medicine: "Internal Medicine",
    Surgery: "Surgery",
    OG: "Obstetrics & Gynecology",
    Paeds: "Pediatrics",
    CommunityHealth: "Community Health",
    BasicScience: "Basic Science",
  };
  return sections[String(discipline)] ?? "Other";
}

function workspaceCard(doc: { id: string; data(): Record<string, unknown> | undefined }) {
  const card = doc.data() ?? {};
  const tags = parseArray(card.tags);
  const mainSection = CardMainSectionSchema.safeParse(card.mainSection);
  return {
    id: doc.id,
    ...card,
    mainSection: mainSection.success ? mainSection.data : legacyMainSection(card.discipline),
    topic: typeof card.topic === "string" && card.topic.trim() ? card.topic : tags[0] || "General",
    boardIds: parseArray(card.boardIds),
    tags,
    lintFlags: parseArray(card.lintFlags),
  } as Card;
}

export async function getWorkspaceForUser(userId: string, idToken: string) {
  const ref = userRef(userId, idToken);
  const [sourcesSnap, cardsSnap, goldSnap, rulesSnap] = await Promise.all([
    ref.collection("sources").get(), ref.collection("cards").get(), ref.collection("goldExamples").get(), ref.collection("ruleSets").get(),
  ]);
  return {
    sources: sourcesSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() })) as Source[],
    cards: cardsSnap.docs.map(workspaceCard),
    goldExamples: goldSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() })) as GoldExample[],
    ruleSets: rulesSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() })),
  };
}

export async function saveWorkspaceForUser(
  userId: string,
  userSources: Source[],
  userCards: Array<Omit<Card, "tags" | "lintFlags"> & { tags: string; lintFlags: string }>,
  idToken: string,
) {
  const ref = userRef(userId, idToken);
  const [existingSources, existingBoards] = await Promise.all([
    ref.collection("sources").get(),
    ref.collection("boards").get(),
  ]);
  const knownSourceIds = new Set(existingSources.docs.map((doc) => doc.id));
  const knownBoardIds = new Set(existingBoards.docs.map((doc) => doc.id));
  for (const source of userSources) {
    if (!knownSourceIds.has(source.id) && source.id) knownSourceIds.add(source.id);
  }
  for (const source of userSources) await ref.collection("sources").doc(source.id).set(source, { merge: true });

  for (const card of userCards) {
    if (!knownSourceIds.has(card.sourceId)) throw new OwnershipError();
    if (card.boardIds?.some((boardId) => !knownBoardIds.has(boardId))) throw new OwnershipError();
    await ref.collection("cards").doc(card.id).set(card, { merge: true });
  }
}

export async function listGoldForUser(userId: string, idToken: string) {
  const snapshot = await userRef(userId, idToken).collection("goldExamples").get();
  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })) as GoldExample[];
}

export async function saveGoldForUser(userId: string, example: GoldExample, idToken: string) {
  await userRef(userId, idToken).collection("goldExamples").doc(example.id).set(example, { merge: true });
}

export async function deleteGoldForUser(userId: string, id: string, idToken: string) {
  const ref = userRef(userId, idToken).collection("goldExamples").doc(id);
  if (!(await ref.get()).exists) return false;
  await ref.delete();
  return true;
}

export async function deleteCardForUser(userId: string, id: string, idToken: string) {
  const ref = userRef(userId, idToken).collection("cards").doc(id);
  if (!(await ref.get()).exists) return false;
  await ref.delete();
  return true;
}

export async function deleteSourceForUser(userId: string, id: string, idToken: string) {
  const user = userRef(userId, idToken);
  const ref = user.collection("sources").doc(id);
  if (!(await ref.get()).exists) return false;
  const cards = await user.collection("cards").where("sourceId", "==", id).get();
  for (const card of cards.docs) await card.delete();
  await ref.delete();
  return true;
}

export async function exportAcceptedForUser(userId: string, deckName: string, idToken: string) {
  const snapshot = await userRef(userId, idToken).collection("cards").where("status", "==", "accepted").get();
  const accepted = snapshot.docs.map((doc) => { const card = doc.data() ?? {}; return { id: doc.id, ...card, tags: parseArray(card.tags), lintFlags: parseArray(card.lintFlags) }; }) as Card[];
  return exportAnki(accepted, deckName);
}

export async function deleteAccountData(userId: string, idToken: string) {
  const user = userRef(userId, idToken);
  for (const collectionId of ["sources", "cards", "goldExamples", "ruleSets", "settings", "decks", "boards"] as const) {
    const snapshot = await user.collection(collectionId).get();
    for (const doc of snapshot.docs) await doc.delete();
  }
  await user.delete();
}