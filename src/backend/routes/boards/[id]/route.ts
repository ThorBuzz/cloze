import { BoardUpdateSchema } from "@/lib/schemas";
import { firestoreForToken } from "@/lib/firestore-rest";
import { getRequestSession } from "@/lib/session";

function parseIds(value: unknown) {
  if (Array.isArray(value)) return value.filter((id): id is string => typeof id === "string");
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
    } catch {
      return [];
    }
  }
  return [];
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getRequestSession(request);
  if (!session) return Response.json({ error: "Authentication required." }, { status: 401 });
  const { id } = await context.params;
  const board = await firestoreForToken(session.idToken).collection(`users/${session.user.id}/boards`).doc(id).get();
  return board.exists
    ? Response.json({ id: board.id, ...board.data() })
    : Response.json({ error: "Board not found." }, { status: 404 });
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getRequestSession(request);
  if (!session) return Response.json({ error: "Authentication required." }, { status: 401 });
  const { id } = await context.params;
  const firestore = firestoreForToken(session.idToken);
  const collection = firestore.collection(`users/${session.user.id}/boards`);
  const boardRef = collection.doc(id);
  const board = await boardRef.get();
  if (!board.exists) return Response.json({ error: "Board not found." }, { status: 404 });

  const parsed = BoardUpdateSchema.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid board update." }, { status: 400 });
  const update: Record<string, unknown> = { updatedAt: new Date().toISOString() };

  if (parsed.data.name !== undefined) {
    const existing = await collection.get();
    if (existing.docs.some((doc) => doc.id !== id && String(doc.get("name")).toLowerCase() === parsed.data.name.toLowerCase())) {
      return Response.json({ error: "A board with this name already exists." }, { status: 409 });
    }
    update.name = parsed.data.name;
  }
  if (parsed.data.description !== undefined) update.description = parsed.data.description;

  if (parsed.data.membership) {
    const { cardId, action } = parsed.data.membership;
    const cardRef = firestore.collection(`users/${session.user.id}/cards`).doc(cardId);
    const card = await cardRef.get();
    if (!card.exists) return Response.json({ error: "Card not found." }, { status: 404 });
    const boardIds = parseIds(card.get("boardIds"));
    const nextBoardIds = action === "add"
      ? [...new Set([...boardIds, id])]
      : boardIds.filter((boardId) => boardId !== id);
    await card.set({ boardIds: nextBoardIds });
  }

  await boardRef.set(update, { merge: true });
  return Response.json({ id, ...(await boardRef.get()).data() });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getRequestSession(request);
  if (!session) return Response.json({ error: "Authentication required." }, { status: 401 });
  const { id } = await context.params;
  const firestore = firestoreForToken(session.idToken);
  const boardRef = firestore.collection(`users/${session.user.id}/boards`).doc(id);
  const board = await boardRef.get();
  if (!board.exists) return Response.json({ error: "Board not found." }, { status: 404 });

  const cards = await firestore.collection(`users/${session.user.id}/cards`).get();
  for (const card of cards.docs) {
    const boardIds = parseIds(card.get("boardIds"));
    if (boardIds.includes(id)) await card.set({ boardIds: boardIds.filter((boardId) => boardId !== id) });
  }
  await boardRef.delete();
  return Response.json({ deleted: true });
}
