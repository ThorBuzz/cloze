import { describe, expect, it } from "vitest";
import { lintCard, parseClozes, previewClozes } from "@/lib/cloze";
import type { Card } from "@/lib/schemas";

const validCard = {
  text: "A patient with fever has {{c1::falciparum malaria}} confirmed by microscopy in Ghana.",
  extra: "- Parasitaemia supports the diagnosis\n- Consider the clinical context",
  sourceQuote: "A patient with fever has falciparum malaria confirmed by microscopy in Ghana.",
} as Pick<Card, "text" | "extra" | "sourceQuote">;

describe("cloze utilities", () => {
  it("parses and previews cloze answers", () => {
    expect(parseClozes(validCard.text)).toHaveLength(1);
    expect(previewClozes(validCard.text, "front")).toContain("[...]");
    expect(previewClozes(validCard.text, "back")).toContain("falciparum malaria");
  });

  it("blanks only the active cloze and shows its hint", () => {
    const text = "The patient has {{c1::fever::temperature rise}} and {{c2::rash::skin finding}} after exposure.";
    expect(previewClozes(text, "front", 1)).toContain("[temperature rise] and rash");
    expect(previewClozes(text, "front", 2)).toContain("fever and [skin finding]");
    expect(previewClozes(text, "back", 1)).toContain("fever and rash");
  });

  it("flags missing clozes, long answers, and numbering gaps", () => {
    expect(lintCard({ ...validCard, text: "A visible sentence with enough words to pass but no cloze." })).toContain("No cloze present");
    expect(lintCard({ ...validCard, text: "A patient in Ghana has {{c1::a very long answer with more than six words}} confirmed today." })).toContain("Cloze longer than 6 words");
    expect(lintCard({ ...validCard, text: "A patient in Ghana has {{c2::malaria}} confirmed by careful microscopy today." })).toContain("Cloze numbering gap");
  });

  it("accepts consecutive cloze numbers and flags malformed syntax", () => {
    const multiple = "In severe malaria, infected cells express {{c1::PfEMP1}} which binds endothelial {{c2::ICAM-1 and CD36}} to cause sequestration.";
    expect(lintCard({ ...validCard, text: multiple })).not.toContain("Invalid or unbalanced cloze syntax");
    expect(lintCard({ ...validCard, text: "A visible sentence with enough words but a malformed {{c1::answer} token." })).toContain("Invalid or unbalanced cloze syntax");
  });

  it("flags an isolated drug-name cloze", () => {
    const text = "The outpatient receives {{c1::amoxicillin}} after a diagnosis of bacterial infection with fever.";
    expect(lintCard({ ...validCard, text })).toContain("Check drug cloze context");
  });
});
