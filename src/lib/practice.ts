import { previewClozes } from "@/lib/cloze";
import type { Card } from "@/lib/schemas";

type PracticeComparisonRow = { attribute: string; a: string; b: string };

export type PracticeContent = {
  format: string;
  prompt: string;
  answer: string;
  details: string[];
  chain: string[];
  comparison: {
    entityA: string;
    entityB: string;
    rows: PracticeComparisonRow[];
  } | null;
};

export function getPracticeContent(card: Pick<Card, "text" | "format" | "formatData" | "extra">): PracticeContent {
  const data = card.formatData;
  if (!data) {
    return {
      format: card.format || "cloze",
      prompt: previewClozes(card.text, "front"),
      answer: previewClozes(card.text, "back"),
      details: card.extra ? [card.extra] : [],
      chain: [],
      comparison: null,
    };
  }

  switch (data.format) {
    case "cloze":
      return {
        format: data.format,
        prompt: previewClozes(data.clozeText, "front"),
        answer: previewClozes(data.clozeText, "back"),
        details: card.extra ? [card.extra] : [],
        chain: [],
        comparison: null,
      };
    case "vignette_action":
      return {
        format: data.format,
        prompt: `${data.vignette}\n\n${data.question}`,
        answer: data.answer,
        details: [
          data.ifUnstable ? `If unstable: ${data.ifUnstable}` : "",
          card.extra,
        ].filter(Boolean),
        chain: [],
        comparison: null,
      };
    case "mechanism_why":
      return {
        format: data.format,
        prompt: data.question,
        answer: data.answer,
        details: card.extra ? [card.extra] : [],
        chain: data.causalChain,
        comparison: null,
      };
    case "contrast_lookup":
      return {
        format: data.format,
        prompt: `What best distinguishes ${data.entityA} from ${data.entityB}?`,
        answer: data.pivot,
        details: card.extra ? [card.extra] : [],
        chain: [],
        comparison: {
          entityA: data.entityA,
          entityB: data.entityB,
          rows: data.rows,
        },
      };
    case "ordering_steps":
      return {
        format: data.format,
        prompt: `${data.scenario}\n\nWhat is the correct sequence?`,
        answer: data.steps.map(({ step }, index) => `${index + 1}. ${step}`).join("\n"),
        details: [
          ...data.steps.flatMap(({ rationale }, index) => rationale ? [`Step ${index + 1}: ${rationale}`] : []),
          data.commonMistake ? `Common mistake: ${data.commonMistake}` : "",
          card.extra,
        ].filter(Boolean),
        chain: [],
        comparison: null,
      };
    case "error_spot":
      return {
        format: data.format,
        prompt: `Find the error in this statement:\n\n${data.statement}`,
        answer: data.correction,
        details: [`Flawed segment: ${data.flawedSegment}`, card.extra].filter(Boolean),
        chain: [],
        comparison: null,
      };
  }
}
