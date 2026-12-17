import { firestoreForToken } from "@/lib/firestore-rest";
import { getRequestSession } from "@/lib/session";


export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getRequestSession(request); if (!session) return Response.json({ error:"Authentication required." }, { status:401 });
  const { id } = await context.params;
  const deck = await firestoreForToken(session.idToken).collection(`users/${session.user.id}/decks`).doc(id).get();
  return deck.exists ? Response.json({ id: deck.id, ...deck.data() }) : Response.json({ error:"Deck not found." }, { status:404 });
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getRequestSession(request); if (!session) return Response.json({ error:"Authentication required." }, { status:401 });
  const { id } = await context.params; const collection = firestoreForToken(session.idToken).collection(`users/${session.user.id}/decks`); const ref = collection.doc(id); const deck = await ref.get();
  if (!deck.exists) return Response.json({ error:"Deck not found." }, { status:404 });
  if (deck.get("isInbox") === true) return Response.json({ error:"Inbox cannot be renamed or deleted." }, { status:400 });
  const body = await request.json() as { name?: string; description?: string | null; mergeIntoId?: string };
  if (body.mergeIntoId) {
    const target = await collection.doc(body.mergeIntoId).get(); if (!target.exists) return Response.json({ error:"Target deck not found." }, { status:404 });
    const cards = await firestoreForToken(session.idToken).collection(`users/${session.user.id}/cards`).get();
    for (const card of cards.docs) if (card.get("deckId") === id) await card.set({ deckId: body.mergeIntoId });
  }
  if (body.name || body.description !== undefined) {
    const update: Record<string, unknown> = { updatedAt:new Date().toISOString() };
    if (body.name) update.name = body.name.trim(); if (body.description !== undefined) update.description = body.description;
    await ref.set(update);
  }
  return Response.json({ id, ...((await ref.get()).data()) });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getRequestSession(request); if (!session) return Response.json({ error:"Authentication required." }, { status:401 });
  const { id } = await context.params; const body = await request.json() as { mode?: "move"|"delete" };
  const firestore = firestoreForToken(session.idToken); const collection = firestore.collection(`users/${session.user.id}/decks`); const deck = await collection.doc(id).get();
  if (!deck.exists) return Response.json({ error:"Deck not found." }, { status:404 }); if (deck.get("isInbox") === true) return Response.json({ error:"Inbox cannot be renamed or deleted." }, { status:400 });
  const cards = await firestore.collection(`users/${session.user.id}/cards`).get();
  if (body.mode === "delete") for (const card of cards.docs) if (card.get("deckId") === id) await card.delete();
  else { for (const card of cards.docs) if (card.get("deckId") === id) await card.set({ deckId:"inbox" }); }
  await deck.delete(); return Response.json({ deleted:true });
}
