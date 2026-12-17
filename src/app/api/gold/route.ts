import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { GoldExampleSchema } from "@/lib/schemas";
import { getRequestSession } from "@/lib/session";
import { z } from "zod";
import { deleteGoldForUser, listGoldForUser, OwnershipError, saveGoldForUser } from "@/lib/user-data";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  return NextResponse.json(await listGoldForUser(session.user.id, session.idToken));
}

export async function POST(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const userId = session.user.id;
  const payload = await request.json() as Record<string, unknown>;
  const candidate = {
    id: typeof payload.id === "string" ? payload.id : randomUUID(),
    inputSnippet: payload.inputSnippet,
    cardText: payload.cardText,
    cardExtra: payload.cardExtra,
    note: typeof payload.note === "string" ? payload.note : "",
    createdAt: new Date().toISOString(),
  };
  const parsed = GoldExampleSchema.safeParse(candidate);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  try {
    await saveGoldForUser(userId, parsed.data, session.idToken);
  } catch (error) {
    if (error instanceof OwnershipError) return NextResponse.json({ error: "Gold example not found." }, { status: 404 });
    throw error;
  }
  return NextResponse.json(parsed.data);
}

export async function DELETE(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const parsed = z.object({ id: z.string().min(1) }).safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Example id is required." }, { status: 400 });
  const deleted = await deleteGoldForUser(session.user.id, parsed.data.id, session.idToken);
  return deleted
    ? NextResponse.json({ deleted: true })
    : NextResponse.json({ error: "Gold example not found." }, { status: 404 });
}
