import { ensureDefaultRules, defaultRules } from "@/lib/db";
import { firestoreForToken } from "@/lib/firestore-rest";
import { RulesUpdateSchema } from "@/lib/schemas";
import { getRequestSession } from "@/lib/session";


export async function GET(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return Response.json({ error: "Authentication required." }, { status: 401 });
  const active = await ensureDefaultRules(session.user.id, session.idToken);
  return Response.json(active);
}

export async function PUT(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return Response.json({ error: "Authentication required." }, { status: 401 });
  const parsed = RulesUpdateSchema.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "Rules content must be text." }, { status: 400 });
  const active = await ensureDefaultRules(session.user.id, session.idToken);
  const activeRef = firestoreForToken(session.idToken).collection(`users/${session.user.id}/ruleSets`).doc("default");
  const content = parsed.data.reset ? defaultRules : parsed.data.content!;
  await activeRef.set({ content }, { merge: true });
  return Response.json({ ...active, content });
}
