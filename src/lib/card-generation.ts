import { randomUUID } from "node:crypto";
import { lintCard } from "@/lib/cloze";
import {
  GeneratedCardsEnvelopeSchema,
  RecapSchema,
  V1_FORMATS,
  V1GeneratedModelCardSchema,
  type Card,
  type CardFormatContent,
  type GeneratedModelCard,
  type Recap,
} from "@/lib/schemas";

const enabledFormats = new Set<string>(V1_FORMATS);

export type RejectedGeneratedCard = { index: number; problems: string[] };
export type ParsedGeneratedCard = Omit<
  Card,
  "deckId" | "boardIds" | "exportedAt" | "verifiedAt" | "status" | "lintFlags" | "createdAt"
>;

function normalizeText(value: string) {
  return value.normalize("NFKC")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function quoteInSource(quote: string, source: string) {
  const normalizedQuote = normalizeText(quote);
  return normalizedQuote.length >= 10 && normalizeText(source).includes(normalizedQuote);
}

function contentFor(card: GeneratedModelCard): CardFormatContent {
  switch (card.format) {
    case "cloze":
      return { format: card.format, clozeText: card.clozeText };
    case "vignette_action":
      return {
        format: card.format,
        vignette: card.vignette,
        question: card.question,
        answer: card.answer,
        ifUnstable: card.ifUnstable,
      };
    case "mechanism_why":
      return {
        format: card.format,
        question: card.question,
        causalChain: card.causalChain,
        answer: card.answer,
      };
    case "contrast_lookup":
      return {
        format: card.format,
        entityA: card.entityA,
        entityB: card.entityB,
        rows: card.rows,
        pivot: card.pivot,
      };
    case "ordering_steps":
      return {
        format: card.format,
        scenario: card.scenario,
        steps: card.steps,
        commonMistake: card.commonMistake,
      };
    case "error_spot":
      return {
        format: card.format,
        statement: card.statement,
        flawedSegment: card.flawedSegment,
        correction: card.correction,
      };
  }
}

function toClozeText(card: GeneratedModelCard) {
  switch (card.format) {
    case "cloze":
      return card.clozeText;
    case "vignette_action":
      return `${card.vignette}\n\n${card.question} {{c1::${card.answer}}}`;
    case "mechanism_why":
      return `${card.question} {{c1::${card.answer}}}`;
    case "contrast_lookup":
      return `What best distinguishes ${card.entityA} from ${card.entityB}? {{c1::${card.pivot}}}`;
    case "ordering_steps":
      return `${card.scenario}\n\nWhat is the correct sequence? {{c1::${card.steps.map(({ step }) => step).join(" → ")}}}`;
    case "error_spot":
      return `${card.statement}\n\nCorrection: {{c1::${card.correction}}}`;
  }
}

function toExtra(card: GeneratedModelCard) {
  const notes = [
    `Why it fits: ${card.extra.whyItFits}`,
    card.extra.distractorComparison ? `Differential: ${card.extra.distractorComparison}` : null,
    card.extra.mechanism ? `Mechanism: ${card.extra.mechanism}` : null,
  ];

  if (card.format === "vignette_action" && card.ifUnstable) notes.push(`If unstable: ${card.ifUnstable}`);
  if (card.format === "mechanism_why") notes.push(`Causal chain: ${card.causalChain.join(" → ")}`);
  if (card.format === "contrast_lookup") {
    notes.push(`Comparison: ${card.rows.map(({ attribute, a, b }) => `${attribute}: ${a} vs ${b}`).join("; ")}`);
  }
  if (card.format === "ordering_steps" && card.commonMistake) notes.push(`Common mistake: ${card.commonMistake}`);
  if (card.format === "error_spot") notes.push(`Flawed segment: ${card.flawedSegment}`);

  return notes.filter((note): note is string => Boolean(note)).map((note) => `- ${note}`).join("\n");
}

function clozeProblems(text: string) {
  const clozePattern = /\{\{c(\d+)::(.+?)(?:::(.+?))?\}\}/g;
  const problems: string[] = [];
  const clozes = [...text.matchAll(clozePattern)];
  const indexes = new Set(clozes.map((match) => Number(match[1])));
  if (!indexes.has(1)) problems.push("missing c1");
  if ([...indexes].some((index) => index < 1 || index > 3)) problems.push("only c1 to c3 allowed");
  if ([...indexes].sort((a, b) => a - b).some((index, position) => index !== position + 1)) {
    problems.push("cloze numbering must be sequential");
  }
  if (clozes.some((match) => !match[2].trim())) problems.push("cloze answer is empty");
  if (clozes.some((match) => match[2].trim().split(/\s+/).length > 8)) problems.push("cloze hides too much");

  const leftover = text.replace(clozePattern, "");
  if (/\{\{|\}\}/.test(leftover)) problems.push("broken cloze braces");
  return problems;
}

function answerProblems(answer: string) {
  const problems: string[] = [];
  if (!answer.trim()) problems.push("answer is empty");
  if (answer.trim().split(/\s+/).length > 8) problems.push("answer is longer than 8 words");
  if (/[\r\n{}]/.test(answer)) problems.push("answer contains unsupported cloze syntax");
  return problems;
}

function generatedCardProblems(card: GeneratedModelCard, sourceText: string) {
  const problems: string[] = [];
  if (!quoteInSource(card.sourceQuote, sourceText)) problems.push("sourceQuote not found in source");

  if (card.format === "cloze") {
    problems.push(...clozeProblems(card.clozeText));
  } else {
    if (card.format === "vignette_action" || card.format === "mechanism_why") {
      problems.push(...answerProblems(card.answer));
    } else if (card.format === "contrast_lookup") {
      problems.push(...answerProblems(card.pivot));
    } else if (card.format === "ordering_steps") {
      problems.push(...answerProblems(card.steps.map(({ step }) => step).join(" → ")));
    } else if (card.format === "error_spot") {
      problems.push(...answerProblems(card.correction));
      if (!card.statement.includes(card.flawedSegment)) problems.push("flawedSegment is not part of statement");
    }
    problems.push(...clozeProblems(toClozeText(card)));
  }

  return problems;
}

function paperFromExamAngle(examAngle: GeneratedModelCard["examAngle"]): Card["paper"] {
  if (examAngle === "paper_1") return "P1";
  if (examAngle === "paper_2") return "P2";
  return "Both";
}

function disciplineFromMainSection(mainSection: GeneratedModelCard["mainSection"]): Card["discipline"] {
  switch (mainSection) {
    case "Internal Medicine": return "Medicine";
    case "Surgery": return "Surgery";
    case "Obstetrics & Gynecology": return "OG";
    case "Pediatrics": return "Paeds";
    case "Community Health": return "CommunityHealth";
    case "Basic Science": return "BasicScience";
    case "Other": return "Other";
  }
}

function toStoredCard(card: GeneratedModelCard, sourceId: string): ParsedGeneratedCard {
  const needsVerification = card.needsVerification;
  return {
    id: randomUUID(),
    sourceId,
    text: toClozeText(card),
    extra: toExtra(card),
    mainSection: card.mainSection,
    topic: card.topic,
    paper: paperFromExamAngle(card.examAngle),
    discipline: disciplineFromMainSection(card.mainSection),
    tags: [card.specialty, card.topic, card.lens, card.examAngle],
    sourceQuote: card.sourceQuote,
    needsVerification,
    verificationReason: needsVerification
      ? card.verificationReason || "check against current Ghana STG"
      : null,
    format: card.format,
    formatData: contentFor(card),
    examAngle: card.examAngle,
    lens: card.lens,
    specialty: card.specialty,
  };
}

export function parseGeneration(raw: unknown, sourceText: string, sourceId: string) {
  if (!raw || typeof raw !== "object" || !Object.prototype.hasOwnProperty.call(raw, "recap")) {
    throw new Error("Generated response is missing the required recap field.");
  }
  const envelope = GeneratedCardsEnvelopeSchema.safeParse(raw);
  if (!envelope.success) {
    throw new Error(envelope.error.issues[0]?.message ?? "Generated response did not match the required envelope.");
  }

  const cards: ParsedGeneratedCard[] = [];
  const rejected: RejectedGeneratedCard[] = [];
  const idByRef = new Map<string, string>();

  envelope.data.cards.forEach((item, index) => {
    const format = (item as { format?: string } | null)?.format;
    if (!format || !enabledFormats.has(format)) {
      rejected.push({ index, problems: ["unknown or disabled format"] });
      return;
    }

    const parsedCard = V1GeneratedModelCardSchema.safeParse(item);
    if (!parsedCard.success) {
      rejected.push({
        index,
        problems: parsedCard.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`),
      });
      return;
    }
    const card = parsedCard.data;
    const problems = generatedCardProblems(card, sourceText);
    if (idByRef.has(card.ref)) problems.push("duplicate ref");
    if (problems.length) {
      rejected.push({ index, problems });
      return;
    }

    const stored = toStoredCard(card, sourceId);
    idByRef.set(card.ref, stored.id);
    cards.push(stored);
  });

  const recapWarnings: string[] = [];
  let recap: Recap | null = null;
  const parsedRecap = RecapSchema.safeParse(envelope.data.recap);
  if (!parsedRecap.success) {
    recapWarnings.push("The recap did not match the required format and was not saved.");
  } else {
    const pearls = parsedRecap.data.pearls.flatMap((pearl, index) => {
      if (!quoteInSource(pearl.sourceQuote, sourceText)) {
        recapWarnings.push(`Recap point ${index + 1} had no matching source quote and was omitted.`);
        return [];
      }
      const cardRefs = pearl.cardRefs.flatMap((ref) => {
        const id = idByRef.get(ref);
        if (!id) {
          recapWarnings.push(`Recap point ${index + 1} referenced a card that was not saved.`);
          return [];
        }
        return [id];
      });
      return [{ ...pearl, cardRefs }];
    });
    recap = { ...parsedRecap.data, pearls };
  }

  return { cards, recap, rejected, recapWarnings };
}

export function generatedCardLintFlags(card: ParsedGeneratedCard, existing: Array<Pick<Card, "text">> = []) {
  return lintCard(card, existing);
}
