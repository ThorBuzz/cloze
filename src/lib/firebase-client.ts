"use client";

import { getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { doc, getDoc, getFirestore, setDoc } from "firebase/firestore";
import type { User } from "firebase/auth";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyBIIizSlTQCGTPbESMa-HqY5idX7xEeVS8",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "quecreator-22932.firebaseapp.com",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "quecreator-22932",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "quecreator-22932.firebasestorage.app",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "115816727802",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "1:115816727802:web:5193b4a4dc291a7087f543",
};

const app = getApps()[0] ?? initializeApp(firebaseConfig);
export const firebaseAuth = getAuth(app);
export const firestore = getFirestore(app);

export async function ensureUserData(user: User) {
  const userRef = doc(firestore, "users", user.uid);
  await setDoc(userRef, { id: user.uid, updatedAt: new Date().toISOString() }, { merge: true });

  const rulesRef = doc(firestore, "users", user.uid, "ruleSets", "default");
  if (!(await getDoc(rulesRef)).exists()) {
    await setDoc(rulesRef, {
      id: "default",
      name: "MDCG Stage 1 defaults",
      content: "- Use only facts supported by the source text.\n- Keep cloze cards atomic and include the clinical pivot.\n- Set needsVerification=true for Ghana-specific dosing or protocol claims.",
      isActive: true,
      createdAt: new Date().toISOString(),
    });
  }

  const inboxRef = doc(firestore, "users", user.uid, "decks", "inbox");
  if (!(await getDoc(inboxRef)).exists()) {
    const now = new Date().toISOString();
    await setDoc(inboxRef, { id:"inbox", userId:user.uid, name:"Inbox", description:null, colour:"primary", isInbox:true, createdAt:now, updatedAt:now });
  }

  const settingsRef = doc(firestore, "users", user.uid, "settings", "main");
  if (!(await getDoc(settingsRef)).exists()) {
    await setDoc(settingsRef, {
      deckName: "MDCG Stage 1::ClozeForge",
      model: "gemini-3.5-flash-lite",
      provider: "gemini",
      reduceAnimations: false,
      privacyBannerDismissed: false,
      onboardingComplete: false,
    });
  }
}
