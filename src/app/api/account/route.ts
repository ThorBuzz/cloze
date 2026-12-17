import { NextResponse } from "next/server";
import { z } from "zod";
import { getRequestSession } from "@/lib/session";
import { deleteAccountData } from "@/lib/user-data";

export const runtime = "nodejs";

export async function DELETE(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const confirmation = z.object({ confirm: z.literal("DELETE") }).safeParse(await request.json());
  if (!confirmation.success) return NextResponse.json({ error: "Confirm deletion by entering DELETE." }, { status: 400 });

  await deleteAccountData(session.user.id, session.idToken);
  return NextResponse.json({ deleted: true });
}