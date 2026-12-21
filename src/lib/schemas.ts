import { z } from "zod";
import { LLM_MODEL_IDS } from "@/lib/llm/provider";

export const PaperSchema = z.enum(["P1", "P2", "Both"]);
export const DisciplineSchema = z.enum([
  "Medicine",
  "Surgery",
  "OG",
  "Paeds",
  "CommunityHealth",
  "BasicScience",
  "Other",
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
export const CardFormatSchema = z.enum([
  "cloze",
  "vignette_action",
  "mechanism_why",
  "contrast_lookup",
  "ordering_steps",
  "error_spot",
]);
export const ALL_FORMATS = CardFormatSchema.options;
export const V1_FORMATS = [
  "cloze",
  "vignette_action",
  "mechanism_why",
  "contrast_lookup",
] as const satisfies readonly z.infer<typeof CardFormatSchema>[];
export const ExamAngleSchema = z.enum(["paper_1", "paper_2", "both"]);
export const CardLensSchema = z.enum([
  "mechanism",
  "classic_presentation",
  "next_best_step",
  "pharmacology",
  "prevention_community",
]);
export const MAX_GENERATED_CARD_COUNT = 20;
export const LlmProviderSchema = z.enum(["anthropic", "gemini"]);
export const GenerationModelSchema = z.enum(LLM_MODEL_IDS);

const generatedText = z.string().trim().min(1).max(4000);
const modelCardBase = {
  ref: z.string().trim().min(1).max(40),
  topic: z.string().trim().min(1).max(80),
  specialty: z.string().trim().min(1).max(80),
  mainSection: CardMainSectionSchema,
  examAngle: ExamAngleSchema,
  lens: CardLensSchema,
  sourceQuote: z.string().trim().min(10).max(1500),
  needsVerification: z.boolean(),
  verificationReason: z.string().max(500).nullable(),
  extra: z.strictObject({
    whyItFits: generatedText,
    distractorComparison: z.string().max(1000).nullable(),
    mechanism: z.string().max(1000).nullable(),
  }),
};

const cardContentSchemas = {
  cloze: z.strictObject({
    format: z.literal("cloze"),
    clozeText: generatedText,
  }),
  vignette_action: z.strictObject({
    format: z.literal("vignette_action"),
    vignette: generatedText,
    question: generatedText,
    answer: generatedText,
    ifUnstable: z.string().max(1000).nullable(),
  }),
  mechanism_why: z.strictObject({
    format: z.literal("mechanism_why"),
    question: generatedText,
    causalChain: z.array(generatedText).min(2).max(6),
    answer: generatedText,
  }),
  contrast_lookup: z.strictObject({
    format: z.literal("contrast_lookup"),
    entityA: generatedText,
    entityB: generatedText,
    rows: z.array(z.strictObject({
      attribute: generatedText,
      a: generatedText,
      b: generatedText,
    })).min(1).max(6),
    pivot: generatedText,
  }),
  ordering_steps: z.strictObject({
    format: z.literal("ordering_steps"),
    scenario: generatedText,
    steps: z.array(z.strictObject({
      step: generatedText,
      rationale: z.string().max(1000).nullable(),
    })).min(3).max(8),
    commonMistake: z.string().max(1000).nullable(),
  }),
  error_spot: z.strictObject({
    format: z.literal("error_spot"),
    statement: generatedText,
    flawedSegment: generatedText,
    correction: generatedText,
  }),
};

export const CardFormatContentSchema = z.discriminatedUnion("format", [
  cardContentSchemas.cloze,
  cardContentSchemas.vignette_action,
  cardContentSchemas.mechanism_why,
  cardContentSchemas.contrast_lookup,
  cardContentSchemas.ordering_steps,
  cardContentSchemas.error_spot,
]);

const generatedCardSchemas = {
  cloze: cardContentSchemas.cloze.extend(modelCardBase),
  vignette_action: cardContentSchemas.vignette_action.extend(modelCardBase),
  mechanism_why: cardContentSchemas.mechanism_why.extend(modelCardBase),
  contrast_lookup: cardContentSchemas.contrast_lookup.extend(modelCardBase),
  ordering_steps: cardContentSchemas.ordering_steps.extend(modelCardBase),
  error_spot: cardContentSchemas.error_spot.extend(modelCardBase),
};

export const GeneratedModelCardSchema = z.discriminatedUnion("format", [
  generatedCardSchemas.cloze,
  generatedCardSchemas.vignette_action,
  generatedCardSchemas.mechanism_why,
  generatedCardSchemas.contrast_lookup,
  generatedCardSchemas.ordering_steps,
  generatedCardSchemas.error_spot,
]);

export const V1GeneratedModelCardSchema = z.union([
  generatedCardSchemas.cloze,
  generatedCardSchemas.vignette_action,
  generatedCardSchemas.mechanism_why,
  generatedCardSchemas.contrast_lookup,
]);

export const RecapSchema = z.strictObject({
  title: z.string().trim().min(1).max(120),
  coreTakeaway: z.string().trim().min(1).max(1000),
  pearls: z.array(z.strictObject({
    text: z.string().trim().min(1).max(500),
    sourceQuote: z.string().trim().min(10).max(1500),
    cardRefs: z.array(z.string().trim().min(1).max(40)).max(MAX_GENERATED_CARD_COUNT),
  })).max(8),
});

export const GeneratedModelCardsSchema = z.strictObject({
  cards: z.array(V1GeneratedModelCardSchema).min(1).max(MAX_GENERATED_CARD_COUNT),
  recap: RecapSchema.nullable(),
});

function providerJsonSchema(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(providerJsonSchema);
  if (!value || typeof value !== "object") return value;

  const record = value as Record<string, unknown>;
  const converted = Object.fromEntries(
    Object.entries(record)
      .filter(([key]) => key !== "$schema" && key !== "const")
      .map(([key, child]) => [key, providerJsonSchema(child)]),
  );
  if (Object.prototype.hasOwnProperty.call(record, "const")) converted.enum = [record.const];
  return converted;
}

export function outputJsonSchema() {
  return providerJsonSchema(z.toJSONSchema(GeneratedModelCardsSchema));
}

export const GeneratedCardsEnvelopeSchema = z.strictObject({
  cards: z.array(z.unknown()).min(1).max(MAX_GENERATED_CARD_COUNT),
  recap: z.unknown(),
});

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
  format: CardFormatSchema.nullable().optional(),
  formatData: CardFormatContentSchema.nullable().optional(),
  examAngle: ExamAngleSchema.nullable().optional(),
  lens: CardLensSchema.nullable().optional(),
  specialty: z.string().max(80).nullable().optional(),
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
  recap: RecapSchema.nullable().optional(),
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

export const ProfileSchema = z.strictObject({
  displayName: z.string().trim().min(1).max(80),
  avatar: z.string().max(180_000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/).nullable(),
});

export type Paper = z.infer<typeof PaperSchema>;
export type Discipline = z.infer<typeof DisciplineSchema>;
export type Card = z.infer<typeof CardSchema>;
export type CardFormat = z.infer<typeof CardFormatSchema>;
export type CardFormatContent = z.infer<typeof CardFormatContentSchema>;
export type ExamAngle = z.infer<typeof ExamAngleSchema>;
export type CardLens = z.infer<typeof CardLensSchema>;
export type Board = z.infer<typeof BoardSchema>;
export type Source = z.infer<typeof SourceSchema>;
export type Recap = z.infer<typeof RecapSchema>;
export type StudyGuide = z.infer<typeof StudyGuideSchema>;
export type StudyGuideSection = z.infer<typeof StudyGuideSectionSchema>;
export type StudyGuideHighlight = z.infer<typeof StudyGuideHighlightSchema>;
export type GeneratedCard = z.infer<typeof GeneratedCardSchema>;
export type GeneratedModelCard = z.infer<typeof GeneratedModelCardSchema>;
export type GoldExample = z.infer<typeof GoldExampleSchema>;
export type LlmProvider = z.infer<typeof LlmProviderSchema>;
export type RuleSet = z.infer<typeof RuleSetSchema>;
export type UserSettings = z.infer<typeof UserSettingsSchema>;
export type Profile = z.infer<typeof ProfileSchema>;
