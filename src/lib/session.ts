import { cookies } from "next/headers";

export type AppSession = { user: { id: string; email?: string; name?: string }; idToken: string };

async function verifyCookie(cookie: string | undefined): Promise<AppSession | null> {
  if (!cookie) return null;
  try {
    const { verifyAppSession } = await import("@/lib/firebase-auth");
    const decoded = await verifyAppSession(cookie);
    return { user: { id: decoded.sub, email: decoded.email, name: decoded.name }, idToken: decoded.idToken };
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
    const { verifyFirebaseIdToken } = await import("@/lib/firebase-auth");
    const idToken = authorization.slice(7);
    const decoded = await verifyFirebaseIdToken(idToken);
    return { user: { id: decoded.sub, email: decoded.email, name: decoded.name }, idToken };
  }
  catch { return null; }
}