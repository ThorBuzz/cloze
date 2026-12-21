import { randomUUID } from "node:crypto";
import { firestoreForToken } from "@/lib/firestore-rest";
import { generationRateLimiter } from "@/lib/rate-limit";
import { getRequestSession } from "@/lib/session";
import { GeneratedStudyGuideSchema, StudyGuideRequestSchema } from "@/lib/schemas";
import { ProviderError, resolveCardGeneration } from "@/lib/llm";

function normalizeText(value: string) {
  return value
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function sourceReference(sourceText: string, quote: string) {
  const normalizedSource = normalizeText(sourceText);
  const normalizedQuote = normalizeText(quote);
  const quoteIndex = normalizedSource.indexOf(normalizedQuote);
  if (quoteIndex < 0) return null;
  const quotedMarker = normalizedQuote.match(/---\s*(slide|page)\s+(\d+)\s*---/i);
  if (quotedMarker) return `${quotedMarker[1][0].toUpperCase()}${quotedMarker[1].slice(1)} ${quotedMarker[2]}`;
  const prefix = normalizedSource.slice(0, quoteIndex);
  const markers = [...prefix.matchAll(/---\s*(slide|page)\s+(\d+)\s*---/gi)];
  const marker = markers.at(-1);
  return marker ? `${marker[1][0].toUpperCase()}${marker[1].slice(1)} ${marker[2]}` : null;
}

function errorResponse(error: unknown) {
  if (error instanceof ProviderError) {
    const status = error.status === 429 ? 429 : error.status === 403 ? 403 : error.status === 503 ? 503 : 502;
    return Response.json({ error: error.message }, { status });
  }
  console.error("Study guide generation failed.", error);
  return Response.json({ error: "The study guide could not be generated. Retry with a shorter source." }, { status: 502 });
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
  const parsed = StudyGuideRequestSchema.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Add lecture material first." }, { status: 400 });
  const body = parsed.data;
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
  const sourceCollection = firestore.collection(`users/${session.user.id}/sources`);
  const existingSource = body.sourceId ? await sourceCollection.doc(body.sourceId).get() : null;
  if (body.sourceId && !existingSource?.exists) return Response.json({ error: "Source not found." }, { status: 404 });

  const systemPrompt = [
    "You are a careful study-guide editor. Use only facts explicitly supported by the lecture source.",
    "Return JSON only with sections and highlights. Divide the source into its main topics in their original order, usually 3-10 sections.",
    "Each section must have title, concise summary, exact contiguous sourceQuote, and 1-3 concise takeaways.",
    "Each highlight must have sectionTitle matching one section title, concise text, rationale explaining its study value, and an exact contiguous sourceQuote.",
    "Choose genuinely central definitions, relationships, distinctions, mechanisms, and repeated concepts; do not claim certainty about exam appearance.",
    "Preserve exact wording in sourceQuote. Do not invent slide or page numbers; source locations are derived from markers in the source.",
    "If the source does not support a useful highlight, return an empty highlights array. Return no additional fields.",
  ].join("\n");

  try {
    let guide;
    let lastValidationError = "The generated guide did not match the required format.";
    for (let attempt = 0; attempt < 2; attempt++) {
      const raw = await resolved.client.generateJson({
        model: resolved.model,
        systemPrompt: `${systemPrompt}${attempt ? `\n\nPrevious output was invalid: ${lastValidationError}. Correct it and return JSON only.` : ""}`,
        sourceText: body.text,
      });
      const result = GeneratedStudyGuideSchema.safeParse(raw);
      if (!result.success) {
        lastValidationError = `Invalid guide format: ${result.error.issues[0]?.message ?? "invalid response"}`;
        continue;
      }
      const normalizedSource = normalizeText(body.text);
      const invalidQuote = [...result.data.sections.map((section) => section.sourceQuote), ...result.data.highlights.map((highlight) => highlight.sourceQuote)]
        .find((quote) => !normalizedSource.includes(normalizeText(quote)));
      if (invalidQuote) {
        lastValidationError = "A source quote could not be matched exactly to the lecture.";
        continue;
      }
      const sectionIds = new Map(result.data.sections.map((section, index) => [normalizeText(section.title), `section-${index + 1}`]));
      const invalidHighlight = result.data.highlights.find((highlight) => !sectionIds.has(normalizeText(highlight.sectionTitle)));
      if (invalidHighlight) {
        lastValidationError = "A highlight referred to a section that was not in the outline.";
        continue;
      }
      guide = {
        sections: result.data.sections.map((section, index) => ({
          id: `section-${index + 1}`,
          ...section,
          sourceReference: sourceReference(body.text, section.sourceQuote),
        })),
        highlights: result.data.highlights.map((highlight, index) => ({
          id: `highlight-${index + 1}`,
          sectionId: sectionIds.get(normalizeText(highlight.sectionTitle))!,
          text: highlight.text,
          rationale: highlight.rationale,
          sourceQuote: highlight.sourceQuote,
          sourceReference: sourceReference(body.text, highlight.sourceQuote),
          enabled: true,
        })),
        createdAt: new Date().toISOString(),
      };
      break;
    }
    if (!guide) return Response.json({ error: `Study guide generation failed after one retry. ${lastValidationError}` }, { status: 502 });

    const sourceId = body.sourceId ?? randomUUID();
    const sourceData = existingSource?.data() ?? {};
    await sourceCollection.doc(sourceId).set({
      id: sourceId,
      title: body.title,
      rawText: typeof sourceData.rawText === "string" ? sourceData.rawText : body.text,
      deckId: sourceData.deckId ?? null,
      createdAt: sourceData.createdAt ?? new Date().toISOString(),
      studyGuide: guide,
    }, { merge: true });
    return Response.json({ sourceId, studyGuide: guide });
  } catch (error) {
    return errorResponse(error);
  }
}
