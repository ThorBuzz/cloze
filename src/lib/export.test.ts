import { describe, expect, it } from "vitest";
import { exportAnki } from "@/lib/export";
import type { Card } from "@/lib/schemas";

const sample = {
  id: "c1",
  sourceId: "s1",
  text: "A patient has {{c1::acute pancreatitis}} after gallstones; HbA1c <6.5%.",
  extra: "- Lipase is elevated\n- Assess severity\nSee **clinical context**.",
  mainSection: "Internal Medicine",
  topic: "Digestive Diseases",
  paper: "P2",
  discipline: "Medicine",
  tags: ["medicine", "Paper 1", "medicine"],
  sourceQuote: "The source quote.",
  needsVerification: true,
  verificationReason: null,
  status: "accepted",
  lintFlags: [],
  createdAt: "2026-01-01T00:00:00.000Z",
} satisfies Card;

describe("Anki export", () => {
  it("writes Cloze import headers and three tab-separated columns", () => {
    const output = exportAnki([sample], "MDCG Theory");
    const lines = output.split("\n");
    expect(lines.slice(0, 6)).toEqual([
      "#separator:tab",
      "#html:true",
      "#notetype:Cloze",
      "#deck:MDCG Theory",
      "#tags column:3",
      "#guid column:4",
    ]);
    expect(lines[6].split("\t")).toHaveLength(4);
    expect(lines[6]).toContain("&bull; Lipase is elevated<br>");
    expect(lines[6]).toContain("<strong>clinical context</strong>");
    expect(lines[6]).toContain("HbA1c &lt;6.5%.");
    expect(lines[6].split("\t")[2]).toBe("medicine Paper_1 Internal_Medicine Digestive_Diseases P2 Medicine verify");
  });

  it("keeps tabs and newlines inside fields from breaking the four-column row", () => {
    const output = exportAnki([{ ...sample, text: "A patient has {{c1::pain}}\tfor two days.\nThe exam is stable." }], "Deck");
    const row = output.split("\n").at(-1)!;
    expect(row.split("\t")).toHaveLength(4);
    expect(row).toContain("{{c1::pain}} for two days.<br>The exam is stable.");
  });
});
