import { useEffect, useState } from "react";
import { browserSessionPersistence, GoogleAuthProvider, createUserWithEmailAndPassword, onAuthStateChanged, sendEmailVerification, sendPasswordResetEmail, setPersistence, signInWithEmailAndPassword, signInWithPopup, signOut, updateProfile, type User } from "firebase/auth";
import { ensureUserData, firebaseAuth } from "@/lib/firebase-client";

let persistenceSetup: Promise<void> | undefined;

function configureSessionPersistence() {
  persistenceSetup ??= setPersistence(firebaseAuth, browserSessionPersistence);
  return persistenceSetup;
}

function authErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Could not initialize your sign-in session.";
}

export async function authenticatedFetch(input: RequestInfo | URL, init: RequestInit = {}) {
  const user = firebaseAuth.currentUser;
  if (!user) throw new Error("Authentication required.");
  const idToken = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${idToken}`);
  return fetch(input, { ...init, headers });
}

export const authClient = {
  signUp: { email: async ({ name, email, password }: { name: string; email: string; password: string }) => {
    try { await configureSessionPersistence(); const credential = await createUserWithEmailAndPassword(firebaseAuth, email, password); await updateProfile(credential.user, { displayName: name }); await ensureUserData(credential.user); return { data: { user: credential.user }, error: null }; }
    catch (error) { return { data: null, error: { message: error instanceof Error ? error.message : "Could not create your account." } }; }
  } },
  signIn: {
    email: async ({ email, password }: { email: string; password: string }) => {
      try { await configureSessionPersistence(); const credential = await signInWithEmailAndPassword(firebaseAuth, email, password); await ensureUserData(credential.user); return { data: { user: credential.user }, error: null }; }
      catch (error) { return { data: null, error: { message: error instanceof Error ? error.message : "Email or password is incorrect." } }; }
    },
    google: async () => {
      try {
        await configureSessionPersistence();
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: "select_account" });
        const credential = await signInWithPopup(firebaseAuth, provider);
        await ensureUserData(credential.user);
        return { data: { user: credential.user }, error: null };
      } catch (error) {
        return { data: null, error: { message: error instanceof Error ? error.message : "Could not sign in with Google." } };
      }
    },
  },
  resetPassword: async ({ email }: { email: string }) => {
    try { await sendPasswordResetEmail(firebaseAuth, email); return { error: null }; }
    catch (error) { return { error: { message: error instanceof Error ? error.message : "Could not send the password reset email." } }; }
  },
  sendVerificationEmail: async () => {
    try {
      if (!firebaseAuth.currentUser) throw new Error("Sign in before requesting a verification email.");
      await sendEmailVerification(firebaseAuth.currentUser);
      return { error: null };
    } catch (error) {
      return { error: { message: error instanceof Error ? error.message : "Could not send the verification email." } };
    }
  },
  signOut: async () => { await signOut(firebaseAuth); },
  updateProfile: async ({ displayName }: { displayName: string }) => {
    const user = firebaseAuth.currentUser;
    if (!user) throw new Error("Authentication required.");
    await updateProfile(user, { displayName });
  },
  useSession: () => {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    useEffect(() => {
      let active = true;
      let unsubscribe: (() => void) | undefined;
      void configureSessionPersistence().then(() => {
        if (!active) return;
        unsubscribe = onAuthStateChanged(
          firebaseAuth,
          (nextUser) => {
            if (!active) return;
            setUser(nextUser);
            setError("");
            setLoading(false);
          },
          (cause) => {
            if (!active) return;
            setError(authErrorMessage(cause));
            setLoading(false);
          },
        );
      }).catch((cause: unknown) => {
        if (!active) return;
        setError(authErrorMessage(cause));
        setLoading(false);
      });
      return () => {
        active = false;
        unsubscribe?.();
      };
    }, []);
    return { data: loading || !user ? null : { user: { id: user.uid, name: user.displayName, email: user.email } }, isPending: loading, error };
  },
};