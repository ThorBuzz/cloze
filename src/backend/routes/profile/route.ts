import { firestoreForToken } from "@/lib/firestore-rest";
import { getRequestSession } from "@/lib/session";
import { ProfileSchema } from "@/lib/schemas";

export async function GET(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return Response.json({ error: "Authentication required." }, { status: 401 });

  const profile = await firestoreForToken(session.idToken)
    .collection(`users/${session.user.id}`)
    .doc("profile/main")
    .get();
  return Response.json({
    displayName: profile.get("displayName") || session.user.name || "",
    avatar: profile.get("avatar") || null,
  });
}

export async function PUT(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return Response.json({ error: "Authentication required." }, { status: 401 });

  const parsed = ProfileSchema.safeParse(await request.json());
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Enter a valid profile." }, { status: 400 });
  }

  await firestoreForToken(session.idToken)
    .collection(`users/${session.user.id}`)
    .doc("profile/main")
    .set(parsed.data, { merge: true });
  return Response.json(parsed.data);
}
