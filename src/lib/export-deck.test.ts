import { describe, expect, it } from "vitest";
import { exportAnki } from "./export";
import type { Card } from "./schemas";

const card = (overrides: Partial<Card>): Card => ({
  id:"card-1", sourceId:"source-1", deckId:"deck-1", text:"{{c1::answer}}", extra:"Back", paper:"P1", discipline:"Medicine", tags:["tag"], sourceQuote:"source", needsVerification:false, verificationReason:null, status:"accepted", lintFlags:[], createdAt:new Date().toISOString(), ...overrides,
});

describe("deck-aware export", () => {
  it("uses the deck name", () => expect(exportAnki([card({})], "MDCG::Medicine")).toContain("#deck:MDCG::Medicine"));
  it("includes verify only for unverified cards", () => {
    const output = exportAnki([card({ needsVerification:true, verifiedAt:null })], "Inbox");
    expect(output).toContain("verify");
    expect(exportAnki([card({ needsVerification:true, verifiedAt:new Date().toISOString() })], "Inbox")).not.toContain("verify");
  });
  it("includes a stable GUID column", () => {
    const output = exportAnki([card({})], "Inbox");
    expect(output).toContain("#guid column:4");
    expect(output).toContain("card-1");
  });
});
