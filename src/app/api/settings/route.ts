import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { userSettings } from "@/lib/db/schema";
import { UserSettingsSchema } from "@/lib/schemas";
import { getRequestSession } from "@/lib/session";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const [settings] = await db.select().from(userSettings).where(eq(userSettings.userId, session.user.id)).limit(1);
  if (!settings) return NextResponse.json({ error: "Settings were not found." }, { status: 404 });
  return NextResponse.json(settings);
}

export async function PUT(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const parsed = UserSettingsSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  await db.insert(userSettings).values({ userId: session.user.id, ...parsed.data })
    .onConflictDoUpdate({ target: userSettings.userId, set: parsed.data });
  return NextResponse.json(parsed.data);
}