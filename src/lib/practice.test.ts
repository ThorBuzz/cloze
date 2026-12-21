import { describe, expect, it } from "vitest";
import { getPracticeContent } from "@/lib/practice";

const extra = "- Why it fits: source-supported.";

describe("practice card content", () => {
  it("uses the cloze front and back for legacy saved cards", () => {
    const content = getPracticeContent({
      text: "SVC syndrome causes {{c1::facial edema::a visible clue}}.",
      format: undefined,
      formatData: undefined,
      extra,
    });

    expect(content.prompt).toContain("[a visible clue]");
    expect(content.answer).toContain("facial edema");
    expect(content.format).toBe("cloze");
  });

  it("creates an action prompt and only exposes the answer on the back", () => {
    const content = getPracticeContent({
      text: "placeholder",
      format: "vignette_action",
      extra,
      formatData: {
        format: "vignette_action",
        vignette: "A patient has facial edema and non-pulsatile JVD.",
        question: "What syndrome is likely?",
        answer: "SVC syndrome",
        ifUnstable: null,
      },
    });

    expect(content.prompt).toContain("What syndrome is likely?");
    expect(content.prompt).not.toContain("SVC syndrome");
    expect(content.answer).toBe("SVC syndrome");
  });

  it("provides comparison rows and the pivot on the answer side", () => {
    const content = getPracticeContent({
      text: "placeholder",
      format: "contrast_lookup",
      extra,
      formatData: {
        format: "contrast_lookup",
        entityA: "SVC obstruction",
        entityB: "right-sided heart failure",
        rows: [{ attribute: "JVD", a: "non-pulsatile", b: "pulsatile" }],
        pivot: "non-pulsatile JVD",
      },
    });

    expect(content.prompt).toContain("SVC obstruction");
    expect(content.answer).toBe("non-pulsatile JVD");
    expect(content.comparison?.rows[0]).toEqual({ attribute: "JVD", a: "non-pulsatile", b: "pulsatile" });
  });
});
