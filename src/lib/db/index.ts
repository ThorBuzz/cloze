import { randomUUID } from "node:crypto";
import { firestoreForToken } from "@/lib/firestore-rest";
import { defaultRules } from "@/lib/default-rules";

export { defaultRules };

export type GenerationRules = { id: string; content: string; [key: string]: unknown };

export async function ensureDefaultRules(userId: string, idToken: string): Promise<GenerationRules> {
  const rulesRef = firestoreForToken(idToken).collection(`users/${userId}/ruleSets`).doc("default");
  const rulesSnapshot = await rulesRef.get();
  const stored = rulesSnapshot.data();
  if (rulesSnapshot.exists && typeof stored?.content === "string" && stored.content.trim()) {
    return { ...stored, id: rulesSnapshot.id, content: stored.content };
  }

  const defaults = {
    id: "default",
    name: "MDCG Stage 1 defaults",
    content: defaultRules,
    isActive: true,
    createdAt: new Date().toISOString(),
  };
  await rulesRef.set(defaults, { merge: true });
  return defaults;
}

const seededExamples = [
  {
    inputSnippet: "Severe Plasmodium falciparum malaria causes microvascular obstruction through cytoadherence.",
    cardText: "In severe Plasmodium falciparum malaria, microvascular obstruction occurs because infected erythrocytes express {{c1::PfEMP1}} proteins that bind endothelial {{c2::ICAM-1 / CD36}}.",
    cardExtra: "- PfEMP1 mediates sequestration of infected erythrocytes\n- This distinguishes falciparum from non-sequestering species",
    note: "P1: tropical pathophysiology",
  },
  {
    inputSnippet: "Acute pancreatitis is diagnosed in a patient with characteristic pain and lipase greater than three times normal.",
    cardText: "A patient with gallstones and epigastric pain radiating to the back has serum {{c1::lipase}} elevated >3x normal, confirming {{c2::acute pancreatitis}}.",
    cardExtra: "- Characteristic pain plus enzyme elevation supports diagnosis\n- Amylase is less specific than lipase",
    note: "P2: diagnosis",
  },
  {
    inputSnippet: "Current Ghana treatment guidance specifies a first-line antimalarial regimen.",
    cardText: "For the stated Ghana protocol, the source recommends {{c1::the listed first-line regimen}} for uncomplicated malaria.",
    cardExtra: "- Confirm the current national recommendation before use\n- Regimens can change with resistance patterns",
    note: "needsVerification=true; check against current Ghana STG",
  },
];

export async function seedDatabase(userId: string, idToken: string) {
  const firestore = firestoreForToken(idToken);
  const now = new Date().toISOString();
  const userRef = firestore.collection("users").doc(userId);
  await userRef.set({ id: userId, updatedAt: now }, { merge: true });

  const inboxRef = userRef.collection("decks").doc("inbox");
  const inbox = await inboxRef.get();
  if (!inbox.exists) {
    await inboxRef.set({ id:"inbox", userId, name:"Inbox", description:null, colour:"primary", isInbox:true, createdAt:now, updatedAt:now });
  }

  const rulesRef = userRef.collection("ruleSets").doc("default");
  if (!(await rulesRef.get()).exists) {
    await rulesRef.set({ id: "default", name: "MDCG Stage 1 defaults", content: defaultRules, isActive: true, createdAt: now });
  }

  const goldRef = userRef.collection("goldExamples");
  const existingGold = await goldRef.get();
  const snippets = new Set(existingGold.docs.map((doc) => doc.get("inputSnippet") as string));
  for (const example of seededExamples) {
    if (!snippets.has(example.inputSnippet)) {
      await goldRef.doc(randomUUID()).set({
        inputSnippet: example.inputSnippet,
        cardText: example.cardText,
        cardExtra: example.cardExtra,
        note: example.note,
        createdAt: now,
      });
    }
  }

  const settingsRef = userRef.collection("settings").doc("main");
  if (!(await settingsRef.get()).exists) {
    await settingsRef.set({
      deckName: "MDCG Stage 1::ClozeForge",
      model: "gemini-3.5-flash-lite",
      provider: "gemini",
      reduceAnimations: false,
      privacyBannerDismissed: false,
      onboardingComplete: false,
    });
  }
}
