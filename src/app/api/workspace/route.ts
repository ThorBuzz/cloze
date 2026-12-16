import { NextResponse } from "next/server";
import { db, seedDatabase } from "@/lib/db";
import { cards, goldExamples, ruleSets, sources } from "@/lib/db/schema";
import { WorkspacePayloadSchema } from "@/lib/schemas";

export const runtime = "nodejs";

export async function GET() {
  await seedDatabase();
  const [sourceRows, cardRows, goldRows, rulesRows] = await Promise.all([
    db.select().from(sources),
    db.select().from(cards),
    db.select().from(goldExamples),
    db.select().from(ruleSets),
  ]);
  return NextResponse.json({
    sources: sourceRows,
    cards: cardRows.map((card) => ({
      ...card,
      tags: JSON.parse(card.tags) as string[],
      lintFlags: JSON.parse(card.lintFlags) as string[],
    })),
    goldExamples: goldRows,
    ruleSets: rulesRows,
  });
}

export async function PUT(request: Request) {
  const parsed = WorkspacePayloadSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  const payload = parsed.data;
  for (const source of payload.sources) {
    await db.insert(sources).values(source).onConflictDoUpdate({ target: sources.id, set: source });
  }
  for (const card of payload.cards) {
    await db.insert(cards).values(card).onConflictDoUpdate({ target: cards.id, set: card });
  }
  return NextResponse.json({ saved: true });
}
