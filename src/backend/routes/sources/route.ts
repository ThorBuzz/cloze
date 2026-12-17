import { getRequestSession } from "@/lib/session";
import { deleteSourceForUser } from "@/lib/user-data";

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getRequestSession(request);
  if (!session) return Response.json({ error: "Authentication required." }, { status: 401 });
  const { id } = await context.params;
  const deleted = await deleteSourceForUser(session.user.id, id, session.idToken);
  return deleted
    ? Response.json({ deleted: true })
    : Response.json({ error: "Source not found." }, { status: 404 });
}
