import { EXTRACT_LIMITS } from "./config";

export type ExtractedImage = {
  blob: Blob;
  marker: string;
  optimizedSize: number;
};

export type PreparedSegment = {
  marker: string;
  text?: string;
  imageIndex?: number;
};

export type PdfSummary = {
  totalPages: number;
  textPages: number;
  scannedPages: number;
  selectedPages: number;
};

export type PreparedDocument = {
  segments: PreparedSegment[];
  images: ExtractedImage[];
  optimizedSize: number;
  pdfSummary?: PdfSummary;
};

export type PrepareOptions = {
  pageRange?: string;
  includeSlideImages?: boolean;
};

export function makeImageBatches<T extends { blob: Blob }>(images: T[]) {
  const batches: T[][] = [];
  let batch: T[] = [];
  let bytes = 0;
  for (const image of images) {
    if (batch.length && (batch.length >= EXTRACT_LIMITS.imagesPerBatch || bytes + image.blob.size > EXTRACT_LIMITS.maxBatchBytes)) {
      batches.push(batch);
      batch = [];
      bytes = 0;
    }
    if (image.blob.size > EXTRACT_LIMITS.maxBatchBytes) throw new Error("An optimized image exceeds the 8 MB batch limit.");
    batch.push(image);
    bytes += image.blob.size;
  }
  if (batch.length) batches.push(batch);
  return batches;
}

function markerForPage(page: number) {
  return `--- Page ${page} ---`;
}

function markerForSlide(slide: number) {
  return `--- Slide ${slide} ---`;
}

export function isScannedPage(text: string) {
  return text.trim().length < EXTRACT_LIMITS.scannedPageCharacterThreshold;
}

function normalizePdfLine(line: string) {
  return line
    .replace(/\bpage\s+\d+\b(?:\s*(?:of|\/)\s*\d+)?/gi, "<page>")
    .replace(/\b\d+\s*(?:of|\/)\s*\d+\b/gi, "<page>")
    .replace(/\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}[/-]\d{1,2}[/-]\d{1,2}|\d{1,2}\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{4}|(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2},?\s+\d{4})\b/gi, "<date>")
    .replace(/\bdate\s*:.*$/i, "<date>")
    .replace(/^\d+$/, "<page>")
    .replace(/\s+/g, " ")
    .replace(/^[\s|•·\-–—]+|[\s|•·\-–—]+$/g, "")
    .toLowerCase()
    .trim();
}

export function cleanPdfTextPages(pages: string[]) {
  const linesByPage = pages.map((page) => page
    .replace(/[\uE000-\uF8FF\uFFFD]/g, " ")
    .replace(/[ \t]+/g, " ")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean));
  const pageThreshold = Math.max(2, Math.ceil(pages.length / 2));
  const pageCounts = new Map<string, number>();
  for (const lines of linesByPage) {
    const candidates = new Set([...lines.slice(0, 3), ...lines.slice(-3)].map(normalizePdfLine).filter(Boolean));
    for (const candidate of candidates) pageCounts.set(candidate, (pageCounts.get(candidate) ?? 0) + 1);
  }
  const repeatedHeadersFooters = new Set(
    [...pageCounts].filter(([, count]) => count >= pageThreshold).map(([line]) => line),
  );
  return linesByPage.map((lines) => lines
    .filter((line) => !repeatedHeadersFooters.has(normalizePdfLine(line)))
    .join("\n")
    .trim());
}

function pdfPageText(items: Array<{ str: string; hasEOL?: boolean; transform?: number[] }>) {
  const lines: string[] = [];
  let current = "";
  let previousY: number | undefined;
  for (const item of items) {
    const y = item.transform?.[5];
    if (current && y !== undefined && previousY !== undefined && Math.abs(y - previousY) > 2) {
      lines.push(current.trim());
      current = "";
    }
    if (item.str) current += `${current && !/\s$/.test(current) ? " " : ""}${item.str}`;
    if (item.hasEOL && current.trim()) {
      lines.push(current.trim());
      current = "";
    }
    previousY = y;
  }
  if (current.trim()) lines.push(current.trim());
  return lines.join("\n");
}

export function parsePageRange(value: string, totalPages: number) {
  const range = value.trim();
  if (!range) {
    if (totalPages > EXTRACT_LIMITS.maxPdfPagesPerRun) {
      throw new Error(`This PDF has ${totalPages} pages. Select no more than ${EXTRACT_LIMITS.maxPdfPagesPerRun} pages per run.`);
    }
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }
  const pages = new Set<number>();
  for (const part of range.split(",")) {
    const match = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!match) throw new Error("Enter PDF pages like 1-3, 5.");
    const start = Number(match[1]);
    const end = Number(match[2] ?? match[1]);
    if (start < 1 || end < start || end > totalPages) throw new Error(`Page range must be between 1 and ${totalPages}.`);
    for (let page = start; page <= end; page++) pages.add(page);
  }
  const selected = [...pages].sort((a, b) => a - b);
  if (selected.length > EXTRACT_LIMITS.maxPdfPagesPerRun) {
    throw new Error(`Select no more than ${EXTRACT_LIMITS.maxPdfPagesPerRun} PDF pages per run.`);
  }
  return selected;
}

function canvasBlob(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("The image could not be encoded.")), "image/jpeg", quality);
  });
}

export async function encodeCanvasWithinTarget(canvas: HTMLCanvasElement) {
  let quality: number = EXTRACT_LIMITS.imageQuality;
  let blob = await canvasBlob(canvas, quality);
  while (blob.size > EXTRACT_LIMITS.maxImageBytes && quality > EXTRACT_LIMITS.minimumImageQuality) {
    quality = Math.max(EXTRACT_LIMITS.minimumImageQuality, quality - EXTRACT_LIMITS.imageQualityStep);
    blob = await canvasBlob(canvas, quality);
  }
  return { blob, quality };
}

function makeCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

async function optimizeCanvas(canvas: HTMLCanvasElement) {
  let current = canvas;
  let encoded = await encodeCanvasWithinTarget(current);
  while (encoded.blob.size > EXTRACT_LIMITS.maxImageBytes && Math.max(current.width, current.height) > EXTRACT_LIMITS.minImageDimension) {
    const scale = 0.85;
    const resized = makeCanvas(Math.max(1, Math.round(current.width * scale)), Math.max(1, Math.round(current.height * scale)));
    const context = resized.getContext("2d");
    if (!context) throw new Error("Image processing is unavailable in this browser.");
    context.drawImage(current, 0, 0, resized.width, resized.height);
    current = resized;
    encoded = await encodeCanvasWithinTarget(current);
  }
  if (encoded.blob.size > EXTRACT_LIMITS.maxImageBytes) {
    throw new Error("This image could not be reduced below 500 KB. Crop it and try again.");
  }
  return encoded;
}

export async function optimizeImageBitmap(bitmap: ImageBitmap, marker: string): Promise<ExtractedImage> {
  let scale = Math.min(1, EXTRACT_LIMITS.maxImageDimension / Math.max(bitmap.width, bitmap.height));
  let canvas = makeCanvas(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)));
  let context = canvas.getContext("2d");
  if (!context) throw new Error("Image processing is unavailable in this browser.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  let encoded = await encodeCanvasWithinTarget(canvas);
  while (encoded.blob.size > EXTRACT_LIMITS.maxImageBytes && Math.max(canvas.width, canvas.height) > EXTRACT_LIMITS.minImageDimension) {
    scale *= 0.85;
    canvas = makeCanvas(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)));
    context = canvas.getContext("2d");
    if (!context) throw new Error("Image processing is unavailable in this browser.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    encoded = await encodeCanvasWithinTarget(canvas);
  }
  if (encoded.blob.size > EXTRACT_LIMITS.maxImageBytes) {
    throw new Error("This image could not be reduced below 500 KB. Crop it and try again.");
  }
  return { blob: encoded.blob, marker, optimizedSize: encoded.blob.size };
}

async function decodeImage(file: File) {
  try {
    return await createImageBitmap(file);
  } catch (error) {
    if (!/\.heic$/i.test(file.name) && file.type !== "image/heic" && file.type !== "image/heif") throw error;
    try {
      const converter = (await import("heic2any")).default;
      const result = await converter({ blob: file, toType: "image/jpeg", quality: EXTRACT_LIMITS.imageQuality });
      return await createImageBitmap(Array.isArray(result) ? result[0] : result);
    } catch {
      throw new Error("This HEIC image could not be converted. Export it as JPG or PNG and try again.");
    }
  }
}

async function prepareImage(file: File, marker: string) {
  const bitmap = await decodeImage(file);
  try {
    return await optimizeImageBitmap(bitmap, marker);
  } finally {
    bitmap.close();
  }
}

function decodeXml(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function xmlAttributes(value: string) {
  return Object.fromEntries([...value.matchAll(/([:\w-]+)\s*=\s*"([^"]*)"/g)].map((match) => [match[1], decodeXml(match[2])]));
}

function xmlRelationships(xml: string) {
  return [...xml.matchAll(/<(?:[\w.-]+:)?Relationship\b([^>]*)\/?>/g)]
    .map((match) => xmlAttributes(match[1]))
    .filter((attributes) => attributes.Id && attributes.Target);
}

function resolvePackagePath(base: string, target: string) {
  const parts = `${base}/${target}`.split("/");
  const normalized: string[] = [];
  for (const part of parts) {
    if (part === "..") normalized.pop();
    else if (part && part !== ".") normalized.push(part);
  }
  return normalized.join("/");
}

type ZipReader = { file(path: string): { async(type: "string"): Promise<string> } | null };

async function zipText(zip: ZipReader, path: string) {
  const entry = zip.file(path);
  return entry ? entry.async("string") : "";
}

function xmlParagraphs(xml: string) {
  return [...xml.matchAll(/<(?:[\w.-]+:)?p\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?p>/g)]
    .map((paragraph) => [...paragraph[1].matchAll(/<(?:[\w.-]+:)?t\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?t>/g)]
      .map((run) => decodeXml(run[1]))
      .join(""))
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

async function preparePptx(file: File, includeSlideImages: boolean): Promise<PreparedDocument> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const presentation = await zipText(zip, "ppt/presentation.xml");
  const presentationRels = await zipText(zip, "ppt/_rels/presentation.xml.rels");
  if (!presentation || !presentationRels) throw new Error("This PowerPoint file could not be read. Save it as .pptx and try again.");
  const relationships = new Map(xmlRelationships(presentationRels).map((rel) => [rel.Id!, resolvePackagePath("ppt", rel.Target!)]));
  const slideIds = [...presentation.matchAll(/<(?:[\w.-]+:)?sldId\b([^>]*)\/?>/g)]
    .map((match) => relationships.get(xmlAttributes(match[1])["r:id"]))
    .filter((path): path is string => Boolean(path));
  const slideContent: Array<{ marker: string; paragraphs: string[]; images: ExtractedImage[] }> = [];
  for (const [index, path] of slideIds.entries()) {
    const slideNumber = index + 1;
    const xml = await zipText(zip, path);
    const relPath = path.replace(/([^/]+)\.xml$/, "_rels/$1.xml.rels");
    const slideRels = new Map(xmlRelationships(await zipText(zip, relPath)).map((rel) => [rel.Id!, resolvePackagePath(path.slice(0, path.lastIndexOf("/")), rel.Target!)]));
    const paragraphs = xmlParagraphs(xml);
    const images: ExtractedImage[] = [];
    if (includeSlideImages) {
      const imageIds = [...xml.matchAll(/<(?:[\w.-]+:)?blip\b([^>]*)\/?>/g)]
        .map((match) => xmlAttributes(match[1])["r:embed"])
        .filter((id): id is string => Boolean(id));
      for (const imageId of [...new Set(imageIds)]) {
        const mediaPath = slideRels.get(imageId);
        const media = mediaPath ? zip.file(mediaPath) : null;
        if (!media) continue;
        if (images.length >= EXTRACT_LIMITS.maxImagesPerSession) {
          throw new Error(`This presentation contains more than ${EXTRACT_LIMITS.maxImagesPerSession} eligible images. Include fewer slide images.`);
        }
        const blob = await media.async("blob");
        try {
          const bitmap = await createImageBitmap(blob);
          if (bitmap.width <= 200 || bitmap.height <= 200) { bitmap.close(); continue; }
          try { images.push(await optimizeImageBitmap(bitmap, `--- Slide ${slideNumber} Image ${images.length + 1} ---`)); }
          finally { bitmap.close(); }
        } catch {
          throw new Error("An embedded PowerPoint image could not be processed.");
        }
      }
    }
    const notesRel = [...xmlRelationships(await zipText(zip, relPath))].find((rel) => rel.Type?.endsWith("/notesSlide"));
    const notePath = notesRel ? resolvePackagePath(path.slice(0, path.lastIndexOf("/")), notesRel.Target!) : "";
    const notesRelPath = notePath ? notePath.replace(/([^/]+)\.xml$/, "_rels/$1.xml.rels") : "";
    const notesXml = notePath ? await zipText(zip, notePath) : "";
    const notesRels = xmlRelationships(await zipText(zip, notesRelPath));
    const slideReference = notesRels.find((rel) => rel.Type?.endsWith("/slide"));
    const notes = slideReference && resolvePackagePath(notePath.slice(0, notePath.lastIndexOf("/")), slideReference.Target!) === path
      ? xmlParagraphs(notesXml).filter((line) => !/^\d+$/.test(line))
      : [];
    slideContent.push({ marker: markerForSlide(slideNumber), paragraphs: [...paragraphs, ...notes], images });
  }
  const duplicateLines = new Set<string>();
  const occurrences = new Map<string, number>();
  for (const slide of slideContent) {
    for (const line of new Set(slide.paragraphs)) {
      if (line.length <= 120) occurrences.set(line, (occurrences.get(line) ?? 0) + 1);
    }
  }
  for (const [line, count] of occurrences) if (count > 1) duplicateLines.add(line);
  const segments: PreparedSegment[] = [];
  const images: ExtractedImage[] = [];
  for (const slide of slideContent) {
    const paragraphs = slide.paragraphs.filter((line) => !duplicateLines.has(line));
    segments.push({ marker: slide.marker, text: paragraphs.join("\n") });
    for (const image of slide.images) {
      segments.push({ marker: image.marker, imageIndex: images.length });
      images.push(image);
    }
  }
  return { segments, images, optimizedSize: new TextEncoder().encode(segments.map((segment) => segment.text ?? "").join("\n")).length + images.reduce((sum, image) => sum + image.optimizedSize, 0) };
}

async function preparePdf(file: File, pageRange?: string): Promise<PreparedDocument> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const document = await loadingTask.promise;
  try {
    const selectedPages = parsePageRange(pageRange ?? "", document.numPages);
    const pageData = await Promise.all(selectedPages.map(async (pageNumber) => {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      const items = content.items.flatMap((item) => "str" in item
        ? [{ str: item.str, hasEOL: item.hasEOL, transform: item.transform }]
        : []);
      return { pageNumber, page, text: pdfPageText(items) };
    }));
    const cleanedText = cleanPdfTextPages(pageData.map((item) => item.text));
    const segments: PreparedSegment[] = [];
    const images: ExtractedImage[] = [];
    let textPages = 0;
    let scannedPages = 0;
    for (const [index, item] of pageData.entries()) {
      const { pageNumber, page } = item;
      const text = cleanedText[index];
      const marker = markerForPage(pageNumber);
      if (!isScannedPage(text)) {
        textPages++;
        segments.push({ marker, text });
        continue;
      }
      scannedPages++;
      const viewportAtDpi = page.getViewport({ scale: EXTRACT_LIMITS.pdfDpi / 72 });
      const scale = Math.min(1, EXTRACT_LIMITS.maxImageDimension / Math.max(viewportAtDpi.width, viewportAtDpi.height));
      const viewport = page.getViewport({ scale: EXTRACT_LIMITS.pdfDpi / 72 * scale });
      const canvas = makeCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("PDF page rendering is unavailable in this browser.");
      await page.render({ canvas, canvasContext: context, viewport }).promise;
      const image = await optimizeCanvas(canvas);
      segments.push({ marker, imageIndex: images.length });
      images.push({ blob: image.blob, marker, optimizedSize: image.blob.size });
    }
    if (selectedPages.length > EXTRACT_LIMITS.maxPdfPagesPerRun) {
      throw new Error(`Select no more than ${EXTRACT_LIMITS.maxPdfPagesPerRun} PDF pages per run.`);
    }
    return {
      segments,
      images,
      optimizedSize: images.reduce((sum, image) => sum + image.optimizedSize, 0) + new TextEncoder().encode(segments.map((segment) => segment.text ?? "").join("\n")).length,
      pdfSummary: { totalPages: document.numPages, textPages, scannedPages, selectedPages: selectedPages.length },
    };
  } finally {
    await loadingTask.destroy();
  }
}

export async function prepareFile(file: File, options: PrepareOptions = {}): Promise<PreparedDocument> {
  if (file.size > EXTRACT_LIMITS.maxFileBytes) throw new Error("Files must be 25 MB or smaller.");
  const extension = file.name.split(".").pop()?.toLowerCase();
  if (extension === "ppt") throw new Error("Legacy .ppt files are not supported. Save the presentation as .pptx and try again.");
  if (extension === "txt" || extension === "md") {
    const text = await file.text();
    return { segments: [{ marker: "", text }], images: [], optimizedSize: new TextEncoder().encode(text).length };
  }
  if (extension === "docx") {
    try {
      const mammoth = (await import("mammoth")).default;
      const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
      return { segments: [{ marker: "", text: result.value }], images: [], optimizedSize: new TextEncoder().encode(result.value).length };
    } catch {
      throw new Error("This Word document could not be read. Try saving it as .docx again.");
    }
  }
  if (extension === "pdf") return preparePdf(file, options.pageRange);
  if (extension === "pptx") return preparePptx(file, options.includeSlideImages ?? false);
  if (["jpg", "jpeg", "png", "webp", "gif", "heic", "heif"].includes(extension ?? "") || file.type.startsWith("image/")) {
    const image = await prepareImage(file, "--- Image 1 ---");
    return { segments: [{ marker: image.marker, imageIndex: 0 }], images: [image], optimizedSize: image.optimizedSize };
  }
  throw new Error("Supported files are .txt, .md, .docx, .pdf, .pptx, JPG, PNG, WebP, GIF, and HEIC.");
}

export async function sha256File(file: File) {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function extractCacheKey(userId: string) {
  return `clozeforge-extract-cache:${userId}`;
}

export function readExtractCache(userId: string, hash: string): string | null {
  const serialized = localStorage.getItem(extractCacheKey(userId));
  if (!serialized) return null;
  let entries: Record<string, string>;
  try {
    entries = JSON.parse(serialized) as Record<string, string>;
  } catch {
    localStorage.removeItem(extractCacheKey(userId));
    return null;
  }
  return typeof entries[hash] === "string" ? entries[hash] : null;
}

export function writeExtractCache(userId: string, hash: string, text: string) {
  const key = extractCacheKey(userId);
  const serialized = localStorage.getItem(key);
  let entries: Record<string, string> = {};
  if (serialized) {
    try {
      entries = JSON.parse(serialized) as Record<string, string>;
    } catch {
      localStorage.removeItem(key);
    }
  }
  try {
    localStorage.setItem(key, JSON.stringify({ ...entries, [hash]: text }));
    return true;
  } catch (error) {
    if (error instanceof DOMException && error.name === "QuotaExceededError") return false;
    throw error;
  }
}
