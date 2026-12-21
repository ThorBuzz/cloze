import { describe, expect, it } from "vitest";
import {
  CardSchema,
  GeneratedModelCardsSchema,
  MAX_GENERATED_CARD_COUNT,
} from "@/lib/schemas";
import { parseGeneration } from "./card-generation";

const sourceQuote = "Elevated non-pulsatile JVD with facial edema suggests obstruction of venous return.";

function baseCard(ref: string) {
  return {
    ref,
    topic: "Superior vena cava syndrome",
    specialty: "Internal Medicine",
    mainSection: "Internal Medicine",
    examAngle: "paper_2",
    lens: "classic_presentation",
    sourceQuote,
    needsVerification: false,
    verificationReason: null,
    extra: {
      whyItFits: "The findings indicate impaired upper-body venous return.",
      distractorComparison: null,
      mechanism: null,
    },
  };
}

function generatedCards(cards: unknown[], recap: unknown = null) {
  return { cards, recap };
}

describe("card generation parsing", () => {
  it("normalizes each enabled format for existing review and export flows", () => {
    const cards = [
      { ...baseCard("k1"), format: "cloze", clozeText: "SVC syndrome causes {{c1::facial edema}}." },
      {
        ...baseCard("k2"),
        format: "vignette_action",
        vignette: "A patient has facial edema and non-pulsatile JVD.",
        question: "What syndrome is most likely?",
        answer: "superior vena cava syndrome",
        ifUnstable: null,
      },
      {
        ...baseCard("k3"),
        format: "mechanism_why",
        question: "Why does SVC obstruction cause facial edema?",
        causalChain: ["Obstructed venous return", "Increased upper-body venous pressure"],
        answer: "increased upper-body venous pressure",
      },
      {
        ...baseCard("k4"),
        format: "contrast_lookup",
        entityA: "SVC obstruction",
        entityB: "right-sided heart failure",
        rows: [{ attribute: "JVD", a: "non-pulsatile", b: "pulsatile" }],
        pivot: "non-pulsatile JVD",
      },
    ];
    const rawRecap = {
      title: "SVC syndrome",
      coreTakeaway: "Facial edema with non-pulsatile JVD suggests impaired venous return.",
      pearls: [{ text: "Look for non-pulsatile JVD.", sourceQuote, cardRefs: ["k1"] }],
    };

    const result = parseGeneration(generatedCards(cards, rawRecap), sourceQuote, "source-1");

    expect(result.cards).toHaveLength(4);
    expect(result.cards.map((card) => card.format)).toEqual([
      "cloze",
      "vignette_action",
      "mechanism_why",
      "contrast_lookup",
    ]);
    expect(result.cards[1].text).toContain("{{c1::superior vena cava syndrome}}");
    expect(result.cards[2].formatData).toMatchObject({ format: "mechanism_why", causalChain: expect.any(Array) });
    expect(result.cards[3].extra).toContain("non-pulsatile vs pulsatile");
    expect(result.recap?.pearls[0].cardRefs).toEqual([result.cards[0].id]);
    expect(result.rejected).toEqual([]);
  });

  it("rejects invalid cards individually and reports recap references that cannot be resolved", () => {
    const valid = { ...baseCard("saved"), format: "cloze", clozeText: "{{c1::facial edema}} is a clinical finding." };
    const badQuote = {
      ...baseCard("bad-quote"),
      sourceQuote: "not present",
      format: "cloze",
      clozeText: "This has {{c1::a valid blank}}.",
    };
    const emptyBlank = {
      ...baseCard("empty-blank"),
      format: "cloze",
      clozeText: "This has {{c1:: }}.",
    };
    const recap = {
      title: "Quick recap",
      coreTakeaway: "Use the clinical pattern.",
      pearls: [{ text: "Facial edema is a clue.", sourceQuote, cardRefs: ["saved", "missing"] }],
    };

    const result = parseGeneration(generatedCards([valid, badQuote, emptyBlank], recap), sourceQuote, "source-1");

    expect(result.cards).toHaveLength(1);
    expect(result.rejected).toHaveLength(2);
    expect(result.rejected[0].problems).toContain("sourceQuote not found in source");
    expect(result.rejected[1].problems).toContain("cloze answer is empty");
    expect(result.recap?.pearls[0].cardRefs).toEqual([result.cards[0].id]);
    expect(result.recapWarnings).toContain("Recap point 1 referenced a card that was not saved.");
  });

  it("requires a non-empty, capped V1 batch", () => {
    const validCard = {
      ...baseCard("k1"),
      format: "cloze",
      clozeText: "SVC syndrome causes {{c1::facial edema}}.",
    };

    expect(() => GeneratedModelCardsSchema.parse({ cards: [], recap: null })).toThrow();
    expect(() => GeneratedModelCardsSchema.parse({
      cards: Array.from({ length: MAX_GENERATED_CARD_COUNT + 1 }, (_, index) => ({ ...validCard, ref: `k${index}` })),
      recap: null,
    })).toThrow();
  });

  it("keeps previously saved legacy cards valid", () => {
    const legacyCard = {
      id: "card-1",
      sourceId: "source-1",
      text: "SVC syndrome causes {{c1::facial edema}}.",
      extra: "- Why it fits: source-supported clinical finding.",
      mainSection: "Internal Medicine",
      topic: "Superior vena cava syndrome",
      paper: "P1",
      discipline: "Medicine",
      tags: [],
      sourceQuote,
      needsVerification: false,
      verificationReason: null,
      status: "accepted",
      lintFlags: [],
      createdAt: "2026-12-21T00:00:00.000Z",
    };

    const parsed = CardSchema.parse(legacyCard);
    expect(parsed.id).toBe("card-1");
    expect(parsed.format).toBeUndefined();
  });
});
