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
export const CardMainSectionSchema = z.enum([
  "Internal Medicine",
  "Surgery",
  "Obstetrics & Gynecology",
  "Pediatrics",
  "Community Health",
  "Basic Science",
  "Other",
]);
export const LlmProviderSchema = z.enum(["anthropic", "gemini"]);
export const GenerationModelSchema = z.enum(LLM_MODEL_IDS);

export const GeneratedCardSchema = z.object({
  text: z.string().min(1),
  extra: z.string().min(1),
  mainSection: CardMainSectionSchema,
  topic: z.string().trim().min(1).max(80),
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
  mainSection: CardMainSectionSchema.optional(),
  topic: z.string().max(80).optional(),
  id: z.string(),
  sourceId: z.string(),
  deckId: z.string().optional(),
  boardIds: z.array(z.string()).optional(),
  exportedAt: z.string().nullable().optional(),
  verifiedAt: z.string().nullable().optional(),
  status: StatusSchema,
  lintFlags: z.array(z.string()),
  createdAt: z.string(),
});

export const StudyGuideSectionSchema = z.object({
  id: z.string(),
  title: z.string().min(1).max(160),
  summary: z.string().min(1).max(600),
  sourceQuote: z.string().min(1),
  sourceReference: z.string().nullable(),
  takeaways: z.array(z.string().min(1).max(300)).min(1).max(5),
});

export const StudyGuideHighlightSchema = z.object({
  id: z.string(),
  sectionId: z.string(),
  text: z.string().min(1).max(600),
  rationale: z.string().min(1).max(300),
  sourceQuote: z.string().min(1),
  sourceReference: z.string().nullable(),
  enabled: z.boolean(),
});

export const StudyGuideSchema = z.object({
  sections: z.array(StudyGuideSectionSchema).min(1).max(15),
  highlights: z.array(StudyGuideHighlightSchema).max(30),
  createdAt: z.string(),
});

export const GeneratedStudyGuideSchema = z.object({
  sections: z.array(z.object({
    title: z.string().min(1).max(160),
    summary: z.string().min(1).max(600),
    sourceQuote: z.string().min(1),
    takeaways: z.array(z.string().min(1).max(300)).min(1).max(5),
  })).min(1).max(15),
  highlights: z.array(z.object({
    sectionTitle: z.string().min(1).max(160),
    text: z.string().min(1).max(600),
    rationale: z.string().min(1).max(300),
    sourceQuote: z.string().min(1),
  })).max(30),
});

export const GeneratedQuizSchema = z.object({
  questions: z.array(z.object({
    question: z.string().min(1).max(600),
    choices: z.array(z.string().min(1).max(300)).min(3).max(5),
    answerIndex: z.number().int().min(0).max(4),
    explanation: z.string().min(1).max(600),
    sourceQuote: z.string().min(1),
  })).min(3).max(10),
}).superRefine((quiz, context) => {
  quiz.questions.forEach((question, index) => {
    if (question.answerIndex >= question.choices.length) {
      context.addIssue({ code: "custom", path: ["questions", index, "answerIndex"], message: "Answer index must refer to an available choice." });
    }
    if (new Set(question.choices.map((choice) => choice.trim().toLowerCase())).size !== question.choices.length) {
      context.addIssue({ code: "custom", path: ["questions", index, "choices"], message: "Answer choices must be distinct." });
    }
  });
});

export const SourceSchema = z.object({
  id: z.string(),
  deckId: z.string().nullable().optional(),
  title: z.string(),
  rawText: z.string(),
  createdAt: z.string(),
  studyGuide: StudyGuideSchema.optional(),
});

export const GoldExampleSchema = z.object({
  id: z.string(),
  inputSnippet: z.string(),
  cardText: z.string(),
  cardExtra: z.string(),
  note: z.string(),
  createdAt: z.string(),
});

export const BoardSchema = z.object({
  id: z.string(),
  name: z.string().trim().min(1).max(80),
  description: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const BoardCreateSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(300).nullable().optional(),
});

export const BoardUpdateSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(300).nullable().optional(),
  membership: z.object({
    cardId: z.string().min(1),
    action: z.enum(["add", "remove"]),
  }).optional(),
}).refine((value) => value.name !== undefined || value.description !== undefined || value.membership !== undefined);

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

export const StudyGuideRequestSchema = z.object({
  sourceId: z.string().optional(),
  title: z.string().trim().min(1).max(120),
  text: z.string().min(40).max(30000, "Source text must be 30,000 characters or fewer."),
  model: GenerationModelSchema.optional(),
  provider: LlmProviderSchema.optional(),
});

export const QuizRequestSchema = z.object({
  sourceId: z.string().min(1),
  highlightIds: z.array(z.string()).min(1).max(30),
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
export type Board = z.infer<typeof BoardSchema>;
export type Source = z.infer<typeof SourceSchema>;
export type StudyGuide = z.infer<typeof StudyGuideSchema>;
export type StudyGuideSection = z.infer<typeof StudyGuideSectionSchema>;
export type StudyGuideHighlight = z.infer<typeof StudyGuideHighlightSchema>;
export type GeneratedCard = z.infer<typeof GeneratedCardSchema>;
export type GoldExample = z.infer<typeof GoldExampleSchema>;
export type LlmProvider = z.infer<typeof LlmProviderSchema>;
export type RuleSet = z.infer<typeof RuleSetSchema>;
export type UserSettings = z.infer<typeof UserSettingsSchema>;
