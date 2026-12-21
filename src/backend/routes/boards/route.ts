import { randomUUID } from "node:crypto";
import { BoardCreateSchema } from "@/lib/schemas";
import { firestoreForToken } from "@/lib/firestore-rest";
import { getRequestSession } from "@/lib/session";

export async function GET(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return Response.json({ error: "Authentication required." }, { status: 401 });
  const snapshot = await firestoreForToken(session.idToken).collection(`users/${session.user.id}/boards`).get();
  return Response.json(snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })));
}

export async function POST(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return Response.json({ error: "Authentication required." }, { status: 401 });
  const parsed = BoardCreateSchema.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Enter a board name." }, { status: 400 });

  const collection = firestoreForToken(session.idToken).collection(`users/${session.user.id}/boards`);
  const existing = await collection.get();
  if (existing.docs.some((doc) => String(doc.get("name")).toLowerCase() === parsed.data.name.toLowerCase())) {
    return Response.json({ error: "A board with this name already exists." }, { status: 409 });
  }
  const now = new Date().toISOString();
  const board = {
    id: randomUUID(),
    name: parsed.data.name,
    description: parsed.data.description ?? null,
    createdAt: now,
    updatedAt: now,
  };
  await collection.doc(board.id).set(board);
  return Response.json(board, { status: 201 });
}
