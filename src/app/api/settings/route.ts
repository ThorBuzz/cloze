import { NextResponse } from "next/server";
import { firestoreForToken } from "@/lib/firestore-rest";
import { UserSettingsSchema } from "@/lib/schemas";
import { getRequestSession } from "@/lib/session";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const firestore = firestoreForToken(session.idToken);
  const settingsRef = firestore.collection(`users/${session.user.id}`).doc("settings/main");
  const settings = await settingsRef.get();
  if (!settings.exists) return NextResponse.json({ error: "Settings were not found." }, { status: 404 });
  return NextResponse.json(settings.data());
}

export async function PUT(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const parsed = UserSettingsSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  await firestoreForToken(session.idToken).collection(`users/${session.user.id}`).doc("settings/main").set(parsed.data, { merge: true });
  return NextResponse.json(parsed.data);
}