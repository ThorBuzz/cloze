import { NextResponse } from "next/server";
import { WorkspacePayloadSchema } from "@/lib/schemas";
import { getRequestSession } from "@/lib/session";
import { getWorkspaceForUser, OwnershipError, saveWorkspaceForUser } from "@/lib/user-data";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  return NextResponse.json(await getWorkspaceForUser(session.user.id, session.idToken));
}

export async function PUT(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const userId = session.user.id;
  const parsed = WorkspacePayloadSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  const payload = parsed.data;
  try {
    await saveWorkspaceForUser(userId, payload.sources, payload.cards, session.idToken);
  } catch (error) {
    if (error instanceof OwnershipError) return NextResponse.json({ error: "Source or card not found." }, { status: 404 });
    throw error;
  }
  return NextResponse.json({ saved: true });
}
