import { z } from "zod";
import { LLM_MODEL_IDS } from "@/lib/llm/provider";

export const PaperSchema = z.enum(["P1", "P2"]);
export const DisciplineSchema = z.enum([
  "Medicine",
  "Surgery",
  "OG",
  "Paeds",
  "CommunityHealth",
  "BasicScience",
]);
export const StatusSchema = z.enum(["draft", "accepted", "rejected"]);
export const LlmProviderSchema = z.enum(["anthropic", "gemini"]);
export const GenerationModelSchema = z.enum(LLM_MODEL_IDS);

export const GeneratedCardSchema = z.object({
  text: z.string().min(1),
  extra: z.string().min(1),
  paper: PaperSchema,
  discipline: DisciplineSchema,
  tags: z.array(z.string()),
  sourceQuote: z.string().min(1),
  needsVerification: z.boolean(),
  verificationReason: z.string().nullable(),
});

export const GeneratedCardsSchema = z.object({
  cards: z.array(GeneratedCardSchema).min(1),
});

export const CardSchema = GeneratedCardSchema.extend({
  id: z.string(),
  sourceId: z.string(),
  deckId: z.string().optional(),
  exportedAt: z.string().nullable().optional(),
  verifiedAt: z.string().nullable().optional(),
  status: StatusSchema,
  lintFlags: z.array(z.string()),
  createdAt: z.string(),
});

export const SourceSchema = z.object({
  id: z.string(),
  deckId: z.string().nullable().optional(),
  title: z.string(),
  rawText: z.string(),
  createdAt: z.string(),
});

export const GoldExampleSchema = z.object({
  id: z.string(),
  inputSnippet: z.string(),
  cardText: z.string(),
  cardExtra: z.string(),
  note: z.string(),
  createdAt: z.string(),
});

export const RuleSetSchema = z.object({
  id: z.string(),
  name: z.string(),
  content: z.string(),
  isActive: z.boolean(),
});

export const WorkspacePayloadSchema = z.object({
  sources: z.array(SourceSchema),
  cards: z.array(CardSchema.extend({ tags: z.string(), lintFlags: z.string() })),
});

export const GenerateRequestSchema = z.object({
  sourceId: z.string().optional(),
  deckId: z.string().optional(),
  title: z.string().optional(),
  text: z.string().min(40).max(30000, "Source text must be 30,000 characters or fewer."),
  model: GenerationModelSchema.optional(),
  provider: LlmProviderSchema.optional(),
});

export const RulesUpdateSchema = z.object({
  content: z.string().optional(),
  reset: z.boolean().optional(),
}).refine((value) => typeof value.content === "string" || value.reset === true);

export const UserSettingsSchema = z.object({
  deckName: z.string().trim().min(1).max(120),
  model: GenerationModelSchema,
  provider: LlmProviderSchema,
  reduceAnimations: z.boolean(),
  privacyBannerDismissed: z.boolean(),
  onboardingComplete: z.boolean(),
});

export type Paper = z.infer<typeof PaperSchema>;
export type Discipline = z.infer<typeof DisciplineSchema>;
export type Card = z.infer<typeof CardSchema>;
export type Source = z.infer<typeof SourceSchema>;
export type GeneratedCard = z.infer<typeof GeneratedCardSchema>;
export type GoldExample = z.infer<typeof GoldExampleSchema>;
export type LlmProvider = z.infer<typeof LlmProviderSchema>;
export type RuleSet = z.infer<typeof RuleSetSchema>;
export type UserSettings = z.infer<typeof UserSettingsSchema>;
