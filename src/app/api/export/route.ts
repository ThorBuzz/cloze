import { NextResponse } from "next/server";
import { z } from "zod";
import { firestoreForToken } from "@/lib/firestore-rest";
import { getRequestSession } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return NextResponse.json({ error:"Authentication required." }, { status:401 });
  const parsed = z.object({ cardIds:z.array(z.string()).min(1) }).safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error:"Card ids are required." }, { status:400 });
  const now = new Date().toISOString();
  const cards = firestoreForToken(session.idToken).collection(`users/${session.user.id}/cards`);
  for (const id of parsed.data.cardIds) {
    const card = await cards.doc(id).get();
    if (card.exists) await card.set({ exportedAt: now });
  }
  return NextResponse.json({ exported:true });
}
