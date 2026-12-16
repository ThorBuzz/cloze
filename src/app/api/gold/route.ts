import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, seedDatabase } from "@/lib/db";
import { goldExamples } from "@/lib/db/schema";
import { GoldExampleSchema } from "@/lib/schemas";
import { z } from "zod";

export const runtime = "nodejs";

export async function GET() {
  await seedDatabase();
  return NextResponse.json(await db.select().from(goldExamples));
}

export async function POST(request: Request) {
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
  await db.insert(goldExamples).values(parsed.data).onConflictDoUpdate({ target: goldExamples.id, set: parsed.data });
  return NextResponse.json(parsed.data);
}

export async function DELETE(request: Request) {
  const parsed = z.object({ id: z.string().min(1) }).safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Example id is required." }, { status: 400 });
  await db.delete(goldExamples).where(eq(goldExamples.id, parsed.data.id));
  return NextResponse.json({ deleted: true });
}
