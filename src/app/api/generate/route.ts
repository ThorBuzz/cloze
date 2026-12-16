import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { desc, eq, ne } from "drizzle-orm";
import { db, seedDatabase } from "@/lib/db";
import { cards as storedCards, goldExamples, ruleSets, sources } from "@/lib/db/schema";
import { GenerateRequestSchema, GeneratedCardsSchema } from "@/lib/schemas";
import { lintCard } from "@/lib/cloze";

export const runtime = "nodejs";
export const maxDuration = 60;

const blueprint = `Ghana MDCG Stage 1 is 200 single-best-answer MCQs. Paper 1 (100): basic and para-clinical sciences. Paper 2 (100): Internal Medicine, Surgery, Obstetrics & Gynaecology, Paediatrics, Community Health. Audience: graduating Ghanaian medical student ready for housemanship. Prioritize Ghanaian/tropical disease context, prevention, rural-to-teaching-hospital decisions, and safe pharmacology. Use USMLE-style single-best-answer reasoning as the design model.`;
const outputSchema = `Return a JSON object only with a cards array. Every card must have: text (cloze text), extra (2-3 concise markdown bullets), paper (P1 or P2), discipline (Medicine, Surgery, OG, Paeds, CommunityHealth, BasicScience), tags (string array), sourceQuote (exact source passage), needsVerification (boolean), verificationReason (string or null).`;

function relevance(snippet: string, example: string) {
  const tokens = (value: string) => new Set(value.toLowerCase().match(/[a-z]{4,}/g) ?? []);
  const sourceTokens = tokens(snippet);
  const exampleTokens = tokens(example);
  const shared = [...sourceTokens].filter((token) => exampleTokens.has(token)).length;
  return shared / Math.max(1, Math.sqrt(sourceTokens.size * exampleTokens.size));
}

function normalizeQuote(value: string) {
  return value
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

export async function POST(request: Request) {
  const parsedRequest = GenerateRequestSchema.safeParse(await request.json());
  if (!parsedRequest.success) return NextResponse.json({ error: parsedRequest.error.issues[0]?.message ?? "Add at least a few sentences of source material." }, { status: 400 });
  const body = parsedRequest.data;
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: "Generation is unavailable until ANTHROPIC_API_KEY is set on the server." }, { status: 503 });
  }

  await seedDatabase();
  const [activeRules] = await db.select().from(ruleSets).where(eq(ruleSets.isActive, true)).limit(1);
  const examples = await db.select().from(goldExamples).orderBy(desc(goldExamples.createdAt));
  const selectedExamples = examples
    .map((example) => ({ example, score: relevance(body.text!, example.inputSnippet) }))
    .sort((left, right) => right.score - left.score)
    .slice(0, Math.min(5, examples.length))
    .map(({ example }) => example);
  const examplesPrompt = selectedExamples.map((example, index) =>
    `Example ${index + 1}\nInput: ${example.inputSnippet}\nCard: ${example.cardText}\nExtra: ${example.cardExtra}`,
  ).join("\n\n");
  const systemPrompt = [
    "You are ClozeForge, a precise medical flashcard editor. Use only facts supported by the provided source.",
    `EXAM BLUEPRINT\n${blueprint}`,
    `ACTIVE RULES\n${activeRules.content}`,
    `GOLD EXAMPLES\n${examplesPrompt || "No examples saved yet."}`,
    `OUTPUT CONTRACT\n${outputSchema}`,
    "Aim for 8-20 atomic cards for a one-page source; do not pad with unsupported facts. Preserve exact source passages in sourceQuote. Return JSON only, with no markdown fences.",
  ].join("\n\n");

  const sourceId = body.sourceId ?? randomUUID();
  const createdAt = new Date().toISOString();

  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  let lastError = "The model returned invalid card data.";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await client.messages.parse({
        model: body.model || "claude-sonnet-5-5",
        max_tokens: 7000,
        system: systemPrompt,
        output_config: { format: zodOutputFormat(GeneratedCardsSchema) },
        messages: [{ role: "user", content: `${attempt ? "Previous output failed validation. Correct it and return JSON only.\n\n" : ""}SOURCE MATERIAL\n${body.text}` }],
      });
      const parsed = GeneratedCardsSchema.safeParse({ cards: response.parsed_output?.cards });
      if (!parsed.success) {
        lastError = `Generated cards did not match the required format: ${parsed.error.issues[0]?.message ?? "invalid response"}`;
        continue;
      }
      const previousCards = await db.select({ text: storedCards.text, status: storedCards.status })
        .from(storedCards)
        .where(ne(storedCards.status, "rejected"));
      const createdCards: Array<typeof parsed.data.cards[number] & { id: string; sourceId: string; status: "draft"; lintFlags: string[]; createdAt: string }> = [];
      for (const card of parsed.data.cards) {
        const quoteMatches = normalizeQuote(body.text).includes(normalizeQuote(card.sourceQuote));
        const lintFlags = lintCard(card, [...previousCards, ...createdCards]);
        if (!quoteMatches) lintFlags.push("Source quote not found in source");
        createdCards.push({
          ...card,
          needsVerification: card.needsVerification || !quoteMatches,
          verificationReason: quoteMatches ? card.verificationReason : "Source quote could not be matched",
          id: randomUUID(),
          sourceId,
          status: "draft",
          lintFlags,
          createdAt,
        });
      }
      await db.insert(sources).values({ id: sourceId, title: body.title ?? "Untitled source", rawText: body.text, createdAt })
        .onConflictDoUpdate({ target: sources.id, set: { title: body.title ?? "Untitled source", rawText: body.text } });
      return NextResponse.json({ cards: createdCards, sourceId, systemPrompt, injectedExamples: selectedExamples });
    } catch (error) {
      lastError = error instanceof Error ? error.message : lastError;
      break;
    }
  }
  return NextResponse.json({ error: `Card generation failed after one retry. ${lastError}` }, { status: 502 });
}
