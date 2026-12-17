import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { firestoreForToken } from "@/lib/firestore-rest";
import { getRequestSession } from "@/lib/session";

export const runtime = "nodejs";

export async function ensureInbox(userId: string, idToken: string) {
  const user = firestoreForToken(idToken).collection(`users/${userId}`);
  const decks = await user.collection("decks").get();
  let inbox = decks.docs.find((doc) => doc.get("isInbox") === true);
  if (!inbox) {
    const existing = decks.docs.find((doc) => String(doc.get("name")).toLowerCase() === "inbox");
    if (existing) {
      await existing.delete();
    }
    const now = new Date().toISOString();
    inbox = await (async () => {
      const id = "inbox";
      await user.collection("decks").doc(id).set({ id, userId, name: "Inbox", description: null, colour: "primary", isInbox: true, createdAt: now, updatedAt: now }, { merge: true });
      return (await user.collection("decks").doc(id).get());
    })();
  }
  const inboxId = inbox.id;
  const cards = await user.collection("cards").get();
  for (const card of cards.docs) {
    if (!card.get("deckId") || String(card.get("deckId")).trim() === "") await card.set({ deckId: inboxId });
  }
  const sources = await user.collection("sources").get();
  for (const source of sources.docs) if (!source.get("deckId") || String(source.get("deckId")).trim() === "") await source.set({ deckId: inboxId });
  return { id: inboxId, name: "Inbox", isInbox: true };
}

export async function GET(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  await ensureInbox(session.user.id, session.idToken);
  const snapshot = await firestoreForToken(session.idToken).collection(`users/${session.user.id}/decks`).get();
  return NextResponse.json(snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })));
}

export async function POST(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const body = await request.json() as { name?: string; description?: string | null; colour?: string };
  const name = body.name?.trim();
  if (!name) return NextResponse.json({ error: "Deck name is required." }, { status: 400 });
  const collection = firestoreForToken(session.idToken).collection(`users/${session.user.id}/decks`);
  const existing = await collection.get();
  if (existing.docs.some((doc) => String(doc.get("name")).toLowerCase() === name.toLowerCase())) return NextResponse.json({ error: "A deck with this name already exists." }, { status: 409 });
  const now = new Date().toISOString();
  const deck = { id: randomUUID(), userId: session.user.id, name, description: body.description ?? null, colour: body.colour ?? "primary", isInbox: false, createdAt: now, updatedAt: now };
  await collection.doc(deck.id).set(deck);
  return NextResponse.json(deck, { status: 201 });
}
