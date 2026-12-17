import { createRemoteJWKSet, jwtVerify, SignJWT } from "jose";

const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || "quecreator-22932";
const jwks = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));

export type FirebaseClaims = {
  sub: string;
  email?: string;
  name?: string;
};

export async function verifyFirebaseIdToken(idToken: string) {
  const { payload } = await jwtVerify(idToken, jwks, {
    issuer: `https://securetoken.google.com/${projectId}`,
    audience: projectId,
  });
  return payload as FirebaseClaims;
}

function sessionSecret() {
  const secret = process.env.SESSION_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET is not configured.");
    return new TextEncoder().encode("clozeforge-local-session-secret");
  }
  return new TextEncoder().encode(secret);
}

export async function createAppSession(payload: FirebaseClaims & { idToken: string }) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(sessionSecret());
}

export async function verifyAppSession(token: string) {
  const { payload } = await jwtVerify(token, sessionSecret());
  return payload as FirebaseClaims & { idToken: string };
}
