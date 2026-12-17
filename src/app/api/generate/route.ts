import { resolveCardGeneration, ProviderError } from "@/lib/llm";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { firestoreForToken } from "@/lib/firestore-rest";
import { GenerateRequestSchema, GeneratedCardsSchema } from "@/lib/schemas";
import { lintCard } from "@/lib/cloze";
import { getRequestSession } from "@/lib/session";
import { generationRateLimiter } from "@/lib/rate-limit";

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
  const session = await getRequestSession(request);
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const userId = session.user.id;
  const rate = generationRateLimiter.consume(userId);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Generation limit reached. Try again in about an hour." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(rate.retryAfterMs / 1000)) } },
    );
  }
  const parsedRequest = GenerateRequestSchema.safeParse(await request.json());
  if (!parsedRequest.success) return NextResponse.json({ error: parsedRequest.error.issues[0]?.message ?? "Add at least a few sentences of source material." }, { status: 400 });
  const body = parsedRequest.data;
  const resolved = resolveCardGeneration({
    provider: body.provider,
    model: body.model,
    anthropicApiKey: process.env.ANTHROPIC_API_KEY,
    geminiApiKey: process.env.GEMINI_API_KEY,
  });
  if (resolved.provider === "gemini" && !process.env.GEMINI_API_KEY) {
    return NextResponse.json({ error: "Generation is unavailable until GEMINI_API_KEY is set on the server." }, { status: 503 });
  }
  if (resolved.provider === "anthropic" && !process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: "Generation is unavailable until ANTHROPIC_API_KEY is set on the server." }, { status: 503 });
  }

  const firestore = firestoreForToken(session.idToken);
  const rulesRef = firestore.collection(`users/${userId}/ruleSets`).doc("default");
  const activeRulesSnap = await rulesRef.get();
  const activeRules = activeRulesSnap.exists ? { id: activeRulesSnap.id, ...(activeRulesSnap.data() as { content: string }) } : null;
  if (!activeRules) return NextResponse.json({ error: "Generation rules are not configured for this account." }, { status: 500 });
  const goldSnapshot = await firestore.collection(`users/${userId}/goldExamples`).get();
  type GoldRecord = { id: string; inputSnippet: string; cardText: string; cardExtra: string; note: string; createdAt?: string };
  const examples = goldSnapshot.docs.map((doc) => ({ id: doc.id, ...(doc.data() as Omit<GoldRecord, "id">) })).sort((left, right) => String(right.createdAt ?? "").localeCompare(String(left.createdAt ?? ""))) as GoldRecord[];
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

  const requestedSource = body.sourceId
    ? await firestore.collection(`users/${userId}/sources`).doc(body.sourceId).get()
    : null;
  const sourceId = requestedSource && !requestedSource.exists
    ? randomUUID()
    : body.sourceId ?? randomUUID();
  const createdAt = new Date().toISOString();

  let lastError = "The model returned invalid card data.";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const raw = await resolved.client.generateCards({
        model: resolved.model,
        systemPrompt: `${systemPrompt}${attempt ? "\n\nPrevious output failed validation. Correct it and return JSON only." : ""}`,
        sourceText: body.text,
      });
      const parsed = GeneratedCardsSchema.safeParse(raw);
      if (!parsed.success) {
        lastError = `Generated cards did not match the required format: ${parsed.error.issues[0]?.message ?? "invalid response"}`;
        continue;
      }
      const previousCardsSnapshot = await firestore.collection(`users/${userId}/cards`).get();
      const previousCards = previousCardsSnapshot.docs.map((doc) => doc.data()).filter((card): card is { text: string; status: string } => Boolean(card && card.status !== "rejected")) as Array<{ text: string; status: string }>;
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
      await firestore.collection(`users/${userId}/sources`).doc(sourceId).set({
        id: sourceId,
        title: body.title ?? "Untitled source",
        rawText: body.text,
        createdAt,
      }, { merge: true });
      for (const card of createdCards) {
        await firestore.collection(`users/${userId}/cards`).doc(card.id).set({
          ...card,
          tags: card.tags,
          lintFlags: card.lintFlags,
        });
      }
      return NextResponse.json({ cards: createdCards, sourceId, systemPrompt, injectedExamples: selectedExamples });
    } catch (error) {
      if (error instanceof ProviderError) {
        if (error.status === 429) {
          return NextResponse.json({ error: "Generation limit reached, try again later" }, { status: 429 });
        }
        if (error.status === 403) {
          return NextResponse.json({ error: "The server's Gemini key is not valid or its project is restricted" }, { status: 403 });
        }
        if (/malformed JSON/i.test(error.message) && attempt === 0) {
          lastError = error.message;
          continue;
        }
      }
      lastError = error instanceof Error ? error.message : lastError;
      break;
    }
  }
  return NextResponse.json({ error: `Card generation failed after one retry. ${lastError}` }, { status: 502 });
}
