import { z } from "zod";
import { getRequestSession } from "@/lib/session";
import { deleteAccountData } from "@/lib/user-data";


export async function DELETE(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return Response.json({ error: "Authentication required." }, { status: 401 });
  const confirmation = z.object({ confirm: z.literal("DELETE") }).safeParse(await request.json());
  if (!confirmation.success) return Response.json({ error: "Confirm deletion by entering DELETE." }, { status: 400 });

  await deleteAccountData(session.user.id, session.idToken);
  return Response.json({ deleted: true });
}