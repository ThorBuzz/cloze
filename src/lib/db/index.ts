import "server-only";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { randomUUID } from "node:crypto";
import * as schema from "@/lib/db/schema";

const globalForDb = globalThis as unknown as { clozeDb?: Database.Database };
export const sqlite = globalForDb.clozeDb ?? new Database(process.env.CLOZEFORGE_DB_PATH ?? "clozeforge.db");
globalForDb.clozeDb = sqlite;
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");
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

export function seedDatabase(userId: string, database: Database.Database = sqlite) {
  const initialize = database.transaction((ownerId: string) => {
    const firstUser = database.prepare("SELECT id FROM user ORDER BY created_at ASC, id ASC LIMIT 1").get() as { id: string } | undefined;
    if (firstUser?.id === ownerId) {
      for (const table of ["sources", "cards", "gold_examples", "rule_sets"] as const) {
        database.prepare(`UPDATE ${table} SET user_id = ? WHERE user_id IS NULL`).run(ownerId);
      }
    }

    const now = new Date().toISOString();
    const existingRules = database.prepare("SELECT id FROM rule_sets WHERE user_id = ? LIMIT 1").get(ownerId);
    if (!existingRules) {
      database.prepare("INSERT INTO rule_sets (id, user_id, name, content, is_active) VALUES (?, ?, ?, ?, ?)")
        .run(randomUUID(), ownerId, "MDCG Stage 1 defaults", defaultRules, 1);
    }

    const existingSnippets = new Set((database.prepare("SELECT input_snippet FROM gold_examples WHERE user_id = ?").all(ownerId) as Array<{ input_snippet: string }>).map((row) => row.input_snippet));
    const insertGold = database.prepare("INSERT INTO gold_examples (id, user_id, input_snippet, card_text, card_extra, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)");
    for (const example of seededExamples) {
      if (!existingSnippets.has(example.inputSnippet)) {
        insertGold.run(randomUUID(), ownerId, example.inputSnippet, example.cardText, example.cardExtra, example.note, now);
      }
    }

    const existingSettings = database.prepare("SELECT user_id FROM user_settings WHERE user_id = ? LIMIT 1").get(ownerId);
    if (!existingSettings) {
      database.prepare("INSERT INTO user_settings (user_id, deck_name, model, reduce_animations, privacy_banner_dismissed, onboarding_complete) VALUES (?, ?, ?, ?, ?, ?)")
        .run(ownerId, "MDCG Stage 1::ClozeForge", "claude-sonnet-5-5", 0, 0, 0);
    }
  });
  initialize(userId);
}
