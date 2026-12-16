import { NextResponse } from "next/server";
import { firestore } from "@/lib/firebase-admin";
import { UserSettingsSchema } from "@/lib/schemas";
import { getRequestSession } from "@/lib/session";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const settingsRef = firestore.collection("users").doc(session.user.id).collection("settings").doc("main");
  const settings = await settingsRef.get();
  if (!settings.exists) return NextResponse.json({ error: "Settings were not found." }, { status: 404 });
  return NextResponse.json(settings.data());
}

export async function PUT(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const parsed = UserSettingsSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  await firestore.collection("users").doc(session.user.id).collection("settings").doc("main").set(parsed.data, { merge: true });
  return NextResponse.json(parsed.data);
}