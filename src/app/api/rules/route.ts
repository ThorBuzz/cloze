import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, defaultRules } from "@/lib/db";
import { ruleSets } from "@/lib/db/schema";
import { RulesUpdateSchema } from "@/lib/schemas";
import { getRequestSession } from "@/lib/session";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const [active] = await db.select().from(ruleSets).where(and(eq(ruleSets.userId, session.user.id), eq(ruleSets.isActive, true))).limit(1);
  if (!active) return NextResponse.json({ error: "Active rules were not found." }, { status: 404 });
  return NextResponse.json(active);
}

export async function PUT(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const parsed = RulesUpdateSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Rules content must be text." }, { status: 400 });
  const [active] = await db.select().from(ruleSets).where(and(eq(ruleSets.userId, session.user.id), eq(ruleSets.isActive, true))).limit(1);
  if (!active) return NextResponse.json({ error: "Active rules were not found." }, { status: 404 });
  const content = parsed.data.reset ? defaultRules : parsed.data.content!;
  await db.update(ruleSets).set({ content }).where(and(eq(ruleSets.id, active.id), eq(ruleSets.userId, session.user.id)));
  return NextResponse.json({ ...active, content });
}
