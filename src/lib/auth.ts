import "server-only";

export const signupEnabled = (process.env.ALLOW_SIGNUP ?? "true").toLowerCase() !== "false";

export function createAuth() {
  return null;
}

export const auth = createAuth();