import "server-only";
import { randomUUID } from "node:crypto";
import { firestoreForToken } from "@/lib/firestore-rest";

export const defaultRules = `- Vignette-style thinking: facts live in clinical context. Keep the clinical trigger/pivot (timeline, lab threshold, drug exposure, exam finding, demographic) VISIBLE outside the cloze.
- Multi-step chains: where relevant, split into sequential clozes (diagnosis -> mechanism -> enzyme/substrate -> next step) using c1, c2, c3.
- Strict atomicity: each {{cN::...}} hides ONE testable unit, ideally <= 5-6 words. Never hide whole sentences.
- Test mechanisms and next-best steps, not only disease names. Include directional arrows (↑/↓) as clozes where they are the point.
- Pharmacology: never cloze a drug name in isolation. Bind it to indication, mechanism, key adverse effect, or contraindication.
- Differentials: isolate the single distinguishing feature between look-alike conditions; produce paired cards.
- Anti-buzzword: prefer descriptive findings over classic buzzwords where it adds reasoning value.
- For each disease/topic where the source supports it, produce a Paper 1 angle (mechanism/basic/para-clinical) AND a Paper 2 angle (diagnosis/management/prevention).
- Ghana/tropical context: prioritize local epidemiology, national protocols, community health/prevention, district-level decisions.
- The extra field: 2-3 bullets covering why the answer fits, the main distractor/differential and how it would differ, and the underlying mechanism.
- Only use facts supported by the source text. Put the supporting passage in sourceQuote. If a card relies on a Ghana-specific or guideline-specific claim (dosing, first-line choice, schedules), set needsVerification=true with a reason ("check against current Ghana STG"). Never invent guideline details. Never merge conflicting regimens into one answer.
- Do not output patient names or identifiers.`;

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
