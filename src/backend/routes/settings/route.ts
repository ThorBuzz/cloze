import { firestoreForToken } from "@/lib/firestore-rest";
import { UserSettingsSchema } from "@/lib/schemas";
import { getRequestSession } from "@/lib/session";


export async function GET(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return Response.json({ error: "Authentication required." }, { status: 401 });
  const firestore = firestoreForToken(session.idToken);
  const settingsRef = firestore.collection(`users/${session.user.id}`).doc("settings/main");
  const settings = await settingsRef.get();
  if (!settings.exists) return Response.json({ error: "Settings were not found." }, { status: 404 });
  return Response.json(settings.data());
}

export async function PUT(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return Response.json({ error: "Authentication required." }, { status: 401 });
  const parsed = UserSettingsSchema.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: parsed.error.flatten() }, { status: 400 });
  await firestoreForToken(session.idToken).collection(`users/${session.user.id}`).doc("settings/main").set(parsed.data, { merge: true });
  return Response.json(parsed.data);
}