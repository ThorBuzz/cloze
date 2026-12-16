import "server-only";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import * as schema from "@/lib/db/schema";

const globalForDb = globalThis as unknown as { clozeDb?: Database.Database };
const sqlite = globalForDb.clozeDb ?? new Database(process.env.CLOZEFORGE_DB_PATH ?? "clozeforge.db");
globalForDb.clozeDb = sqlite;
sqlite.pragma("journal_mode = WAL");
sqlite.exec(`
  CREATE TABLE IF NOT EXISTS sources (
    id TEXT PRIMARY KEY, title TEXT NOT NULL, raw_text TEXT NOT NULL, created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS cards (
    id TEXT PRIMARY KEY, source_id TEXT NOT NULL, text TEXT NOT NULL, extra TEXT NOT NULL,
    paper TEXT NOT NULL CHECK (paper IN ('P1', 'P2')), discipline TEXT NOT NULL,
    tags TEXT NOT NULL, source_quote TEXT NOT NULL, needs_verification INTEGER NOT NULL,
    verification_reason TEXT, status TEXT NOT NULL, lint_flags TEXT NOT NULL, created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS gold_examples (
    id TEXT PRIMARY KEY, input_snippet TEXT NOT NULL, card_text TEXT NOT NULL,
    card_extra TEXT NOT NULL, note TEXT NOT NULL, created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS rule_sets (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, content TEXT NOT NULL, is_active INTEGER NOT NULL
  );
`);

export const db = drizzle(sqlite, { schema });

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

export async function seedDatabase() {
  const [activeRules] = await db.select().from(schema.ruleSets).where(eq(schema.ruleSets.isActive, true)).limit(1);
  if (!activeRules) {
    await db.insert(schema.ruleSets).values({ id: randomUUID(), name: "MDCG Stage 1 defaults", content: defaultRules, isActive: true });
  }
  const existingGold = await db.select({ id: schema.goldExamples.id }).from(schema.goldExamples).limit(1);
  if (!existingGold.length) {
    const now = new Date().toISOString();
    await db.insert(schema.goldExamples).values([
      {
        id: randomUUID(),
        inputSnippet: "Severe Plasmodium falciparum malaria causes microvascular obstruction through cytoadherence.",
        cardText: "In severe Plasmodium falciparum malaria, microvascular obstruction occurs because infected erythrocytes express {{c1::PfEMP1}} proteins that bind endothelial {{c2::ICAM-1 / CD36}}.",
        cardExtra: "- PfEMP1 mediates sequestration of infected erythrocytes\n- This distinguishes falciparum from non-sequestering species",
        note: "P1: tropical pathophysiology",
        createdAt: now,
      },
      {
        id: randomUUID(),
        inputSnippet: "Acute pancreatitis is diagnosed in a patient with characteristic pain and lipase greater than three times normal.",
        cardText: "A patient with gallstones and epigastric pain radiating to the back has serum {{c1::lipase}} elevated >3x normal, confirming {{c2::acute pancreatitis}}.",
        cardExtra: "- Characteristic pain plus enzyme elevation supports diagnosis\n- Amylase is less specific than lipase",
        note: "P2: diagnosis",
        createdAt: now,
      },
      {
        id: randomUUID(),
        inputSnippet: "Current Ghana treatment guidance specifies a first-line antimalarial regimen.",
        cardText: "For the stated Ghana protocol, the source recommends {{c1::the listed first-line regimen}} for uncomplicated malaria.",
        cardExtra: "- Confirm the current national recommendation before use\n- Regimens can change with resistance patterns",
        note: "needsVerification=true; check against current Ghana STG",
        createdAt: now,
      },
    ]);
  }
}
