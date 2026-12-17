import { NextResponse } from "next/server";
import { defaultRules } from "@/lib/db";
import { firestoreForToken } from "@/lib/firestore-rest";
import { RulesUpdateSchema } from "@/lib/schemas";
import { getRequestSession } from "@/lib/session";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const firestore = firestoreForToken(session.idToken);
  const activeRef = firestore.collection(`users/${session.user.id}/ruleSets`).doc("default");
  const activeSnap = await activeRef.get();
  if (!activeSnap.exists) return NextResponse.json({ error: "Active rules were not found." }, { status: 404 });
  const active = { id: activeSnap.id, ...activeSnap.data() };
  return NextResponse.json(active);
}

export async function PUT(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const parsed = RulesUpdateSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Rules content must be text." }, { status: 400 });
  const firestore = firestoreForToken(session.idToken);
  const activeRef = firestore.collection(`users/${session.user.id}/ruleSets`).doc("default");
  const activeSnap = await activeRef.get();
  if (!activeSnap.exists) return NextResponse.json({ error: "Active rules were not found." }, { status: 404 });
  const active = { id: activeSnap.id, ...activeSnap.data() };
  const content = parsed.data.reset ? defaultRules : parsed.data.content!;
  await activeRef.set({ content }, { merge: true });
  return NextResponse.json({ ...active, content });
}
