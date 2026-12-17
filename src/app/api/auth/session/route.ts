import { NextResponse } from "next/server";
import { z } from "zod";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const parsed = z.object({ idToken: z.string().min(1), mode: z.enum(["sign-in", "sign-up"]).default("sign-in") }).safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "A valid ID token is required." }, { status: 400 });

    const [{ verifyFirebaseIdToken, createAppSession }, { seedDatabase }, { signupEnabled }] = await Promise.all([
      import("@/lib/firebase-auth"),
      import("@/lib/db"),
      import("@/lib/auth"),
    ]);

    const decoded = await verifyFirebaseIdToken(parsed.data.idToken);
    const uid = decoded.sub;
    if (parsed.data.mode === "sign-up" && !signupEnabled) {
      return NextResponse.json({ error: "New account sign-up is currently disabled." }, { status: 403 });
    }
    await seedDatabase(uid, parsed.data.idToken);
    const expiresIn = 7 * 24 * 60 * 60 * 1000;
    const cookie = await createAppSession({ sub: uid, email: decoded.email, name: decoded.name, idToken: parsed.data.idToken });
    const response = NextResponse.json({ authenticated: true, userId: uid });
    response.cookies.set("__session", cookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: expiresIn / 1000,
      path: "/",
    });
    return response;
  } catch (error) {
    console.error("Firebase session error", error);
    const message = error instanceof Error ? error.message : "Could not verify your Firebase session.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  const response = NextResponse.json({ signedOut: true });
  response.cookies.set("__session", "", { httpOnly: true, maxAge: 0, path: "/" });
  return response;
}
