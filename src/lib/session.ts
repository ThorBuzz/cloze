import { cookies } from "next/headers";

export type AppSession = { user: { id: string; email?: string; name?: string } };

async function verifyCookie(cookie: string | undefined): Promise<AppSession | null> {
  if (!cookie) return null;
  try {
    const { firebaseAdminAuth } = await import("@/lib/firebase-admin");
    const decoded = await firebaseAdminAuth.verifySessionCookie(cookie, true);
    return { user: { id: decoded.uid, email: decoded.email, name: decoded.name } };
  }
  catch { return null; }
}

export async function getServerSession() {
  const cookieStore = await cookies();
  return verifyCookie(cookieStore.get("__session")?.value);
}

export async function getRequestSession(request: Request) {
  const cookie = request.headers.get("cookie")?.match(/(?:^|;\s*)__session=([^;]+)/)?.[1];
  if (cookie) return verifyCookie(decodeURIComponent(cookie));
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return null;
  try {
    const { firebaseAdminAuth } = await import("@/lib/firebase-admin");
    const decoded = await firebaseAdminAuth.verifyIdToken(authorization.slice(7), true);
    return { user: { id: decoded.uid, email: decoded.email, name: decoded.name } };
  }
  catch { return null; }
}