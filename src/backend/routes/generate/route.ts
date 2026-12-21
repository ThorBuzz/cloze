import { resolveCardGeneration, ProviderError } from "@/lib/llm";
import { randomUUID } from "node:crypto";
import { firestoreForToken } from "@/lib/firestore-rest";
import { GenerateRequestSchema } from "@/lib/schemas";
import { generatedCardLintFlags, parseGeneration } from "@/lib/card-generation";
import { getRequestSession } from "@/lib/session";
import { generationRateLimiter } from "@/lib/rate-limit";
import { ensureDefaultRules } from "@/lib/db";


const blueprint = `Ghana MDCG Stage 1 is 200 single-best-answer MCQs. Paper 1 (100): basic and para-clinical sciences. Paper 2 (100): Internal Medicine, Surgery, Obstetrics & Gynaecology, Paediatrics, Community Health. Audience: graduating Ghanaian medical student ready for housemanship. Prioritize Ghanaian/tropical disease context, prevention, rural-to-teaching-hospital decisions, and safe pharmacology. Use USMLE-style single-best-answer reasoning as the design model.`;
const outputSchema = `Return a strict JSON object with exactly "cards" and "recap". Return 1-20 cards, each using exactly one of these formats: cloze, vignette_action, mechanism_why, contrast_lookup. Every card must include: ref (unique short label such as k1), topic, specialty, mainSection (Internal Medicine, Surgery, Obstetrics & Gynecology, Pediatrics, Community Health, Basic Science, Other), examAngle (paper_1, paper_2, both), lens (mechanism, classic_presentation, next_best_step, pharmacology, prevention_community), sourceQuote (verbatim passage of at least 10 characters), needsVerification, verificationReason (string or null), and extra { whyItFits, distractorComparison (string or null), mechanism (string or null) }. Format-specific fields: cloze requires clozeText with {{c1::...}} syntax using only c1-c3; vignette_action requires vignette, question, concise answer (8 words or fewer), ifUnstable (string or null); mechanism_why requires question, causalChain (2-6 ordered links), concise answer (8 words or fewer); contrast_lookup requires entityA, entityB, rows (1-6 objects with attribute, a, b), and concise pivot (8 words or fewer). Use the cloze formats that best fit the source. Never output ordering_steps or error_spot. recap must be null or { title, coreTakeaway, pearls }, where each pearl has text, a verbatim sourceQuote, and cardRefs containing refs from cards in this response only. Do not invent additional fields or unsupported facts.`;

function relevance(snippet: string, example: string) {
  const tokens = (value: string) => new Set(value.toLowerCase().match(/[a-z]{4,}/g) ?? []);
  const sourceTokens = tokens(snippet);
  const exampleTokens = tokens(example);
  const shared = [...sourceTokens].filter((token) => exampleTokens.has(token)).length;
  return shared / Math.max(1, Math.sqrt(sourceTokens.size * exampleTokens.size));
}

export async function POST(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return Response.json({ error: "Authentication required." }, { status: 401 });
  const userId = session.user.id;
  const rate = generationRateLimiter.consume(userId);
  if (!rate.allowed) {
    return Response.json(
      { error: "Generation limit reached. Try again in about an hour." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(rate.retryAfterMs / 1000)) } },
    );
  }
  const parsedRequest = GenerateRequestSchema.safeParse(await request.json());
  if (!parsedRequest.success) return Response.json({ error: parsedRequest.error.issues[0]?.message ?? "Add at least a few sentences of source material." }, { status: 400 });
  const body = parsedRequest.data;
  const resolved = resolveCardGeneration({
    provider: body.provider,
    model: body.model,
    anthropicApiKey: process.env.ANTHROPIC_API_KEY,
    geminiApiKey: process.env.GEMINI_API_KEY,
  });
  if (resolved.provider === "gemini" && !process.env.GEMINI_API_KEY) {
    return Response.json({ error: "Generation is unavailable until GEMINI_API_KEY is set on the server." }, { status: 503 });
  }
  if (resolved.provider === "anthropic" && !process.env.ANTHROPIC_API_KEY) {
    return Response.json({ error: "Generation is unavailable until ANTHROPIC_API_KEY is set on the server." }, { status: 503 });
  }

  const firestore = firestoreForToken(session.idToken);
  const activeRules = await ensureDefaultRules(userId, session.idToken);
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
    "You are ClozeForge, a precise medical study-card editor. Use only facts supported by the provided source.",
    `EXAM BLUEPRINT\n${blueprint}`,
    `ACTIVE RULES\n${activeRules.content}`,
    `GOLD EXAMPLES\n${examplesPrompt || "No examples saved yet."}`,
    `OUTPUT CONTRACT\n${outputSchema}`,
    "Aim for 8-20 atomic cards for a one-page source; do not pad with unsupported facts. Preserve exact source passages in sourceQuote. Return JSON only, with no markdown fences.",
  ].join("\n\n");

  const requestedSource = body.sourceId
    ? await firestore.collection(`users/${userId}/sources`).doc(body.sourceId).get()
    : null;
  if (body.sourceId && !requestedSource?.exists) {
    return Response.json({ error: "Source not found." }, { status: 404 });
  }
  const sourceId = body.sourceId ?? randomUUID();
  const existingSource = requestedSource?.data() ?? {};
  const createdAt = new Date().toISOString();

  let lastError = "The model returned invalid card data.";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const raw = await resolved.client.generateCards({
        model: resolved.model,
        systemPrompt: `${systemPrompt}${attempt ? "\n\nPrevious output failed validation. Correct it and return JSON only." : ""}`,
        sourceText: body.text,
      });
      let parsed: ReturnType<typeof parseGeneration>;
      try {
        parsed = parseGeneration(raw, body.text, sourceId);
      } catch (error) {
        lastError = `Generated cards did not match the required format: ${error instanceof Error ? error.message : "invalid response"}`;
        continue;
      }
      if (!parsed.cards.length) {
        lastError = `No cards passed validation. ${parsed.rejected[0]?.problems.join("; ") ?? "The model returned no usable cards."}`;
        continue;
      }
      const cardDeckId = typeof body.deckId === "string"
        ? body.deckId
        : typeof existingSource.deckId === "string" ? existingSource.deckId : "inbox";
      const sourceDeckId = typeof existingSource.deckId === "string"
        ? existingSource.deckId
        : typeof body.deckId === "string" ? body.deckId : "inbox";
      const previousCardsSnapshot = await firestore.collection(`users/${userId}/cards`).get();
      const previousCards = previousCardsSnapshot.docs.map((doc) => doc.data()).filter((card): card is { text: string; status: string } => Boolean(card && card.status !== "rejected")) as Array<{ text: string; status: string }>;
      const createdCards: Array<typeof parsed.cards[number] & { deckId: string; boardIds: string[]; status: "accepted"; lintFlags: string[]; createdAt: string }> = [];
      for (const card of parsed.cards) {
        const lintFlags = generatedCardLintFlags(card, [...previousCards, ...createdCards]);
        createdCards.push({
          ...card,
          deckId: cardDeckId,
          boardIds: [],
          status: "accepted",
          lintFlags,
          createdAt,
        });
      }
      await firestore.collection(`users/${userId}/sources`).doc(sourceId).set({
        id: sourceId,
        title: body.title ?? "Untitled source",
        rawText: typeof existingSource.rawText === "string" ? existingSource.rawText : body.text,
        deckId: sourceDeckId,
        createdAt: existingSource.createdAt ?? createdAt,
        recap: parsed.recap,
      }, { merge: true });
      for (const card of createdCards) {
        await firestore.collection(`users/${userId}/cards`).doc(card.id).set({
          ...card,
          tags: card.tags,
          lintFlags: card.lintFlags,
        });
      }
      return Response.json({
        cards: createdCards,
        sourceId,
        recap: parsed.recap,
        rejectedCards: parsed.rejected,
        recapWarnings: parsed.recapWarnings,
        systemPrompt,
        injectedExamples: selectedExamples,
      });
    } catch (error) {
      if (error instanceof ProviderError) {
        if (error.status && error.status >= 400 && error.status < 500) {
          return Response.json({ error: error.message }, { status: error.status });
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
  return Response.json({ error: `Card generation failed after one retry. ${lastError}` }, { status: 502 });
}
