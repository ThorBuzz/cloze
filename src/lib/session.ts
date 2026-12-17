export type AppSession = { user: { id: string; email?: string; name?: string }; idToken: string };

export async function getRequestSession(request: Request) {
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