import { integer, index, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
  image: text("image"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [uniqueIndex("user_email_unique").on(table.email)]);

export const session = sqliteTable("session", {
  id: text("id").primaryKey(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  token: text("token").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
}, (table) => [
  uniqueIndex("session_token_unique").on(table.token),
  index("session_user_id_idx").on(table.userId),
]);

export const account = sqliteTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp_ms" }),
  refreshTokenExpiresAt: integer("refresh_token_expires_at", { mode: "timestamp_ms" }),
  scope: text("scope"),
  password: text("password"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [index("account_user_id_idx").on(table.userId)]);

export const verification = sqliteTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [index("verification_identifier_idx").on(table.identifier)]);

export const sources = sqliteTable("sources", {
  id: text("id").primaryKey(),
  userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  rawText: text("raw_text").notNull(),
  createdAt: text("created_at").notNull(),
});

export const cards = sqliteTable("cards", {
  id: text("id").primaryKey(),
  userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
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
  userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
  inputSnippet: text("input_snippet").notNull(),
  cardText: text("card_text").notNull(),
  cardExtra: text("card_extra").notNull(),
  note: text("note").notNull(),
  createdAt: text("created_at").notNull(),
});

export const ruleSets = sqliteTable("rule_sets", {
  id: text("id").primaryKey(),
  userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  content: text("content").notNull(),
  isActive: integer("is_active", { mode: "boolean" }).notNull(),
});

export const userSettings = sqliteTable("user_settings", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  deckName: text("deck_name").notNull(),
  model: text("model").notNull(),
  reduceAnimations: integer("reduce_animations", { mode: "boolean" }).notNull().default(false),
  privacyBannerDismissed: integer("privacy_banner_dismissed", { mode: "boolean" }).notNull().default(false),
  onboardingComplete: integer("onboarding_complete", { mode: "boolean" }).notNull().default(false),
});
