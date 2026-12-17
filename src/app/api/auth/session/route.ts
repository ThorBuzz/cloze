import { NextResponse } from "next/server";
import { z } from "zod";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const parsed = z.object({ idToken: z.string().min(1), mode: z.enum(["sign-in", "sign-up"]).default("sign-in") }).safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "A valid ID token is required." }, { status: 400 });

    const [{ firebaseAdminAuth }, { seedDatabase }, { signupEnabled }] = await Promise.all([
      import("@/lib/firebase-admin"),
      import("@/lib/db"),
      import("@/lib/auth"),
    ]);

    const decoded = await firebaseAdminAuth.verifyIdToken(parsed.data.idToken, true);
    if (parsed.data.mode === "sign-up" && !signupEnabled) {
      await firebaseAdminAuth.deleteUser(decoded.uid);
      return NextResponse.json({ error: "New account sign-up is currently disabled." }, { status: 403 });
    }
    await seedDatabase(decoded.uid);
    const expiresIn = 14 * 24 * 60 * 60 * 1000;
    const cookie = await firebaseAdminAuth.createSessionCookie(parsed.data.idToken, { expiresIn });
    const response = NextResponse.json({ authenticated: true, userId: decoded.uid });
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
