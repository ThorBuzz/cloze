"use client";

import { useEffect, useState } from "react";
import { GoogleAuthProvider, createUserWithEmailAndPassword, onAuthStateChanged, signInWithEmailAndPassword, signInWithPopup, signOut, updateProfile, type User } from "firebase/auth";
import { firebaseAuth } from "@/lib/firebase-client";

async function createServerSession(user: User, mode: "sign-in" | "sign-up" = "sign-in") {
  const idToken = await user.getIdToken();
  const response = await fetch("/api/auth/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ idToken, mode }),
  });
  const text = await response.text();
  let result: { error?: string } | null = null;
  try {
    result = text ? JSON.parse(text) as { error?: string } : null;
  } catch {
    result = null;
  }
  if (!response.ok) {
    throw new Error(result?.error || `Session failed (${response.status})${text ? `: ${text}` : ""}`);
  }
}

export const authClient = {
  signUp: { email: async ({ name, email, password }: { name: string; email: string; password: string }) => {
    try { const credential = await createUserWithEmailAndPassword(firebaseAuth, email, password); await updateProfile(credential.user, { displayName: name }); await createServerSession(credential.user, "sign-up"); return { data: { user: credential.user }, error: null }; }
    catch (error) { return { data: null, error: { message: error instanceof Error ? error.message : "Could not create your account." } }; }
  } },
  signIn: {
    email: async ({ email, password }: { email: string; password: string }) => {
      try { const credential = await signInWithEmailAndPassword(firebaseAuth, email, password); await createServerSession(credential.user); return { data: { user: credential.user }, error: null }; }
      catch (error) { return { data: null, error: { message: error instanceof Error ? error.message : "Email or password is incorrect." } }; }
    },
    google: async (mode: "sign-in" | "sign-up" = "sign-in") => {
      try {
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: "select_account" });
        const credential = await signInWithPopup(firebaseAuth, provider);
        await createServerSession(credential.user, mode);
        return { data: { user: credential.user }, error: null };
      } catch (error) {
        return { data: null, error: { message: error instanceof Error ? error.message : "Could not sign in with Google." } };
      }
    },
  },
  signOut: async () => { await fetch("/api/auth/session", { method: "DELETE" }).catch(() => undefined); await signOut(firebaseAuth); },
  useSession: () => {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    useEffect(() => onAuthStateChanged(firebaseAuth, (nextUser) => { setUser(nextUser); setLoading(false); }), []);
    return { data: loading || !user ? null : { user: { id: user.uid, name: user.displayName, email: user.email } }, isPending: loading };
  },
};