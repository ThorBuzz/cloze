import { firestoreForToken } from "@/lib/firestore-rest";
import { generationRateLimiter } from "@/lib/rate-limit";
import { getRequestSession } from "@/lib/session";
import { GeneratedQuizSchema, QuizRequestSchema, StudyGuideSchema } from "@/lib/schemas";
import { ProviderError, resolveCardGeneration } from "@/lib/llm";

function normalizeText(value: string) {
  return value
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export async function POST(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return Response.json({ error: "Authentication required." }, { status: 401 });
  const rate = generationRateLimiter.consume(session.user.id);
  if (!rate.allowed) {
    return Response.json(
      { error: "Generation limit reached. Try again in about an hour." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(rate.retryAfterMs / 1000)) } },
    );
  }
  const parsed = QuizRequestSchema.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Choose at least one highlight." }, { status: 400 });
  const body = parsed.data;
  const sourceRef = firestoreForToken(session.idToken).collection(`users/${session.user.id}/sources`).doc(body.sourceId);
  const sourceSnapshot = await sourceRef.get();
  if (!sourceSnapshot.exists) return Response.json({ error: "Source not found." }, { status: 404 });
  const source = sourceSnapshot.data() ?? {};
  const guideResult = StudyGuideSchema.safeParse(source.studyGuide);
  if (!guideResult.success) return Response.json({ error: "This source has no valid study guide yet." }, { status: 409 });
  const selectedIds = new Set(body.highlightIds);
  const highlights = guideResult.data.highlights.filter((highlight) => selectedIds.has(highlight.id) && highlight.enabled);
  if (highlights.length !== selectedIds.size) {
    return Response.json({ error: "One or more selected highlights are unavailable. Refresh the study guide and try again." }, { status: 400 });
  }
  const sourceText = highlights.map((highlight) => highlight.sourceQuote).join("\n\n");
  if (sourceText.length < 40) return Response.json({ error: "Select more lecture material to make a useful quiz." }, { status: 400 });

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

  try {
    const raw = await resolved.client.generateJson({
      model: resolved.model,
      systemPrompt: [
        "You create a short, source-grounded study quiz. Use only supplied lecture passages.",
        "Return JSON only with a questions array containing 3-5 single-best-answer questions.",
        "Each question has question, 3-5 distinct choices, zero-based answerIndex, concise explanation, and exact contiguous sourceQuote copied from the supplied source.",
        "Do not add facts that are not in the source. Do not include an answer key outside answerIndex.",
      ].join("\n"),
      sourceText,
    });
    const result = GeneratedQuizSchema.safeParse(raw);
    if (!result.success) {
      return Response.json({ error: `Quiz generation returned invalid data: ${result.error.issues[0]?.message ?? "invalid response"}` }, { status: 502 });
    }
    const normalizedSource = normalizeText(sourceText);
    const invalidQuestion = result.data.questions.find((question) =>
      question.answerIndex >= question.choices.length || !normalizedSource.includes(normalizeText(question.sourceQuote)),
    );
    if (invalidQuestion) return Response.json({ error: "Quiz questions could not be verified against the selected lecture highlights. Retry the quiz." }, { status: 502 });
    const referenceByQuote = new Map(highlights.map((highlight) => [normalizeText(highlight.sourceQuote), highlight.sourceReference]));
    return Response.json({
      questions: result.data.questions.map((question) => ({
        ...question,
        sourceReference: referenceByQuote.get(normalizeText(question.sourceQuote)) ?? null,
      })),
    });
  } catch (error) {
    if (error instanceof ProviderError) {
      const status = error.status === 429 ? 429 : error.status === 403 ? 403 : error.status === 503 ? 503 : 502;
      return Response.json({ error: error.message }, { status });
    }
    console.error("Quiz generation failed.", error);
    return Response.json({ error: "The quiz could not be generated. Retry with fewer selected highlights." }, { status: 502 });
  }
}
