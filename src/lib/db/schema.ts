import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const sources = sqliteTable("sources", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  rawText: text("raw_text").notNull(),
  createdAt: text("created_at").notNull(),
});

export const cards = sqliteTable("cards", {
  id: text("id").primaryKey(),
  sourceId: text("source_id").notNull(),
  text: text("text").notNull(),
  extra: text("extra").notNull(),
  paper: text("paper", { enum: ["P1", "P2"] }).notNull(),
  discipline: text("discipline", {
    enum: ["Medicine", "Surgery", "OG", "Paeds", "CommunityHealth", "BasicScience"],
  }).notNull(),
  tags: text("tags").notNull(),
  sourceQuote: text("source_quote").notNull(),
  needsVerification: integer("needs_verification", { mode: "boolean" }).notNull(),
  verificationReason: text("verification_reason"),
  status: text("status", { enum: ["draft", "accepted", "rejected"] }).notNull(),
  lintFlags: text("lint_flags").notNull(),
  createdAt: text("created_at").notNull(),
});

export const goldExamples = sqliteTable("gold_examples", {
  id: text("id").primaryKey(),
  inputSnippet: text("input_snippet").notNull(),
  cardText: text("card_text").notNull(),
  cardExtra: text("card_extra").notNull(),
  note: text("note").notNull(),
  createdAt: text("created_at").notNull(),
});

export const ruleSets = sqliteTable("rule_sets", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  content: text("content").notNull(),
  isActive: integer("is_active", { mode: "boolean" }).notNull(),
});
