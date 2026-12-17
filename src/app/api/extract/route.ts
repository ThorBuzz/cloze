import { NextResponse } from "next/server";
import { getRequestSession } from "@/lib/session";
import { extractionRateLimiter } from "@/lib/rate-limit";
import { createGeminiProvider, ProviderError } from "@/lib/llm/gemini";
import { EXTRACT_LIMITS } from "@/lib/extract/config";
import { ExtractValidationError, validateExtractImages } from "./validation";

export const runtime = "nodejs";
export const maxDuration = 60;

type ImageMetadata = { field: string; marker: string };

async function readLimitedBody(request: Request) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > EXTRACT_LIMITS.maxRequestBytes) {
    throw new ExtractValidationError("The extraction request exceeds the 8 MB size limit.", 413);
  }
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > EXTRACT_LIMITS.maxRequestBytes) {
      await reader.cancel();
      throw new ExtractValidationError("The extraction request exceeds the 8 MB size limit.", 413);
    }
    chunks.push(value);
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

function extractMarkedResults(response: string, markers: string[]) {
  const escaped = markers.map((marker) => marker.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const markerPattern = new RegExp(`^(${escaped})\\s*$`, "gm");
  const found = [...response.matchAll(markerPattern)];
  if (found.length !== markers.length || markers.some((marker) => !found.some((match) => match[1] === marker))) {
    throw new ProviderError("AI results could not be matched to their page markers. Retry this batch.", 502);
  }
  return found.map((match, index) => {
    const start = (match.index ?? 0) + match[0].length;
    const end = found[index + 1]?.index ?? response.length;
    return { marker: match[1], text: response.slice(start, end).trim() };
  });
}

export async function POST(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const rate = extractionRateLimiter.consume(session.user.id);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "AI extraction limit reached. Try again later." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(rate.retryAfterMs / 1000)) } },
    );
  }
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data;")) {
    return NextResponse.json({ error: "Send optimized images as a multipart image batch." }, { status: 415 });
  }
  try {
    const body = await readLimitedBody(request);
    let form: FormData;
    try {
      form = await new Response(body, { headers: { "content-type": contentType } }).formData();
    } catch {
      return NextResponse.json({ error: "The image batch format is invalid." }, { status: 400 });
    }
    const metadataValue = form.get("metadata");
    if (typeof metadataValue !== "string") {
      return NextResponse.json({ error: "Image batch metadata is missing." }, { status: 400 });
    }
    let metadata: ImageMetadata[];
    try {
      const parsed = JSON.parse(metadataValue) as { images?: ImageMetadata[] };
      if (!Array.isArray(parsed.images) || !parsed.images.length) throw new Error("Missing image list.");
      metadata = parsed.images;
    } catch {
      return NextResponse.json({ error: "Image batch metadata is invalid." }, { status: 400 });
    }
    if (metadata.length > EXTRACT_LIMITS.imagesPerBatch) {
      return NextResponse.json({ error: `Send no more than ${EXTRACT_LIMITS.imagesPerBatch} images per batch.` }, { status: 413 });
    }
    if (metadata.some((item) => !item || typeof item.field !== "string" || !/^image-\d+$/.test(item.field) || typeof item.marker !== "string")) {
      return NextResponse.json({ error: "Image batch metadata is invalid." }, { status: 400 });
    }
    if (new Set(metadata.map((item) => item.field)).size !== metadata.length) {
      return NextResponse.json({ error: "Image batch metadata contains duplicate images." }, { status: 400 });
    }
    const imageFields = [...form.keys()].filter((key) => key !== "metadata");
    if (imageFields.length !== metadata.length || imageFields.some((field) => !metadata.some((item) => item.field === field))) {
      return NextResponse.json({ error: "Image batch fields do not match the metadata." }, { status: 400 });
    }
    const imageEntries = metadata.map((item) => {
      const uploaded = form.get(item.field);
      if (!(uploaded instanceof File)) throw new ExtractValidationError("An image in this batch is missing.", 415);
      return { file: uploaded, mimeType: uploaded.type, marker: item.marker };
    });
    const images = await Promise.all(imageEntries.map(async ({ file, mimeType, marker }) => ({
      bytes: new Uint8Array(await file.arrayBuffer()),
      mimeType,
      marker,
    })));
    validateExtractImages(images);
    const model = process.env.EXTRACT_MODEL ?? "gemini-4-hydrogen";
    const provider = createGeminiProvider(process.env.GEMINI_API_KEY ?? "");
    const text = await provider.extractText({
      model,
      images: images.map((image) => ({
        data: Buffer.from(image.bytes).toString("base64"),
        mimeType: image.mimeType,
        marker: image.marker,
      })),
    });
    const results = extractMarkedResults(text, images.map((image) => image.marker));
    return NextResponse.json({ results });
  } catch (error) {
    if (error instanceof ExtractValidationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof ProviderError) {
      const status = error.status === 429 ? 429 : error.status === 403 ? 403 : error.status === 503 ? 503 : 502;
      return NextResponse.json({ error: error.message }, { status });
    }
    return NextResponse.json({ error: "This image batch could not be extracted. Retry the batch." }, { status: 502 });
  }
}
