import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, defaultRules, seedDatabase } from "@/lib/db";
import { ruleSets } from "@/lib/db/schema";
import { RulesUpdateSchema } from "@/lib/schemas";

export const runtime = "nodejs";

export async function GET() {
  await seedDatabase();
  const [active] = await db.select().from(ruleSets).where(eq(ruleSets.isActive, true)).limit(1);
  return NextResponse.json(active);
}

export async function PUT(request: Request) {
  const parsed = RulesUpdateSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Rules content must be text." }, { status: 400 });
  await seedDatabase();
  const [active] = await db.select().from(ruleSets).where(eq(ruleSets.isActive, true)).limit(1);
  const content = parsed.data.reset ? defaultRules : parsed.data.content!;
  await db.update(ruleSets).set({ content }).where(eq(ruleSets.id, active.id));
  return NextResponse.json({ ...active, content });
}
