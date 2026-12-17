import { readFile } from "node:fs/promises";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanPdfTextPages, encodeCanvasWithinTarget, extractCacheKey, isScannedPage, makeImageBatches,
  parsePageRange, prepareFile, readExtractCache, sha256File, writeExtractCache,
} from "./client";
import { EXTRACT_LIMITS } from "./config";

vi.mock("mammoth", () => ({
  default: {
    extractRawText: vi.fn(async ({ arrayBuffer }: { arrayBuffer: ArrayBuffer }) => {
      expect(arrayBuffer.byteLength).toBeGreaterThan(0);
      return { value: "Fixture document text" };
    }),
  },
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("client document preparation", () => {
  it("uses the scanned-page threshold and enforces the PDF page cap", () => {
    expect(isScannedPage("short scan")).toBe(true);
    expect(isScannedPage("A".repeat(EXTRACT_LIMITS.scannedPageCharacterThreshold))).toBe(false);
    expect(parsePageRange("1-2, 4", 5)).toEqual([1, 2, 4]);
    expect(() => parsePageRange("", EXTRACT_LIMITS.maxPdfPagesPerRun + 1)).toThrow(/Select no more than 60/);
  });

  it("cleans PDF private-use characters and repeated headers, dates, and page numbers", () => {
    const pages = Array.from({ length: 4 }, (_, index) =>
      `Running title 2026\nDate: 17 December 2026\nUnique content ${index + 1}\nPage ${index + 1} of 4`,
    );
    pages[0] += "\nGlyphs: \uE000 \uF8FF \uFFFD";
    const cleaned = cleanPdfTextPages(pages);
    expect(cleaned.every((page) => !page.includes("Running title"))).toBe(true);
    expect(cleaned.every((page) => !page.includes("Date:"))).toBe(true);
    expect(cleaned.every((page) => !page.includes("Page "))).toBe(true);
    expect(cleaned[0]).toContain("Unique content 1");
    expect(cleaned[0]).toContain("Glyphs:");
    expect(cleaned[0]).not.toMatch(/[\uE000-\uF8FF\uFFFD]/);
  });

  it("extracts Word text from a small DOCX fixture", async () => {
    const bytes = await readFile(new URL("./__fixtures__/sample.docx", import.meta.url));
    const file = new globalThis.File([new Uint8Array(bytes)], "sample.docx");
    const prepared = await prepareFile(file);
    expect(prepared.segments[0].text).toContain("Fixture document text");
  });

  it("keeps PowerPoint slide order and speaker notes from a fixture", async () => {
    const bytes = await readFile(new URL("./__fixtures__/ordered-notes.pptx", import.meta.url));
    const file = new globalThis.File([new Uint8Array(bytes)], "sample.pptx");
    const prepared = await prepareFile(file);
    const text = prepared.segments.map((segment) => `${segment.marker}\n${segment.text}`).join("\n");
    expect(text.indexOf("Second slide")).toBeLessThan(text.indexOf("First slide"));
    expect(text).toContain("Speaker note one");
    expect(text).not.toContain("Repeated footer");
  });

  it("steps image quality down until the size target is met", async () => {
    const canvas = {
      toBlob: (callback: BlobCallback, type?: string, quality?: number) => {
        const size = quality && quality > 0.5 ? EXTRACT_LIMITS.maxImageBytes + 1 : 100;
        callback(new Blob([new Uint8Array(size)], { type }));
      },
    } as HTMLCanvasElement;
    const result = await encodeCanvasWithinTarget(canvas);
    expect(result.quality).toBe(0.5);
    expect(result.blob.size).toBeLessThanOrEqual(EXTRACT_LIMITS.maxImageBytes);
    expect(result.blob.type).toBe("image/jpeg");
  });

  it("batches optimized images within both request caps", () => {
    const images = Array.from({ length: 10 }, () => ({ blob: new Blob([new Uint8Array(100)]) }));
    expect(makeImageBatches(images).map((batch) => batch.length)).toEqual([8, 2]);
  });

  it("reuses extracted text from the current user's hash cache", async () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    const file = new globalThis.File(["cache fixture"], "cache.txt");
    const hash = await sha256File(file);
    writeExtractCache("user-a", hash, "cached extraction");
    expect(readExtractCache("user-a", hash)).toBe("cached extraction");
    expect(readExtractCache("user-b", hash)).toBeNull();
    expect(extractCacheKey("user-a")).not.toBe(extractCacheKey("user-b"));
  });

  it("re-encodes images as JPEG rather than passing metadata-bearing source bytes through", async () => {
    const source = { width: 800, height: 600, close: vi.fn() } as unknown as ImageBitmap;
    const drawn: unknown[] = [];
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({ drawImage: (...args: unknown[]) => drawn.push(...args) }),
      toBlob: (callback: BlobCallback, type?: string) => callback(new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0x00])], { type })),
    };
    vi.stubGlobal("document", { createElement: () => canvas });
    const { optimizeImageBitmap } = await import("./client");
    const optimized = await optimizeImageBitmap(source, "--- Image 1 ---");
    expect(drawn).toContain(source);
    expect(optimized.blob.type).toBe("image/jpeg");
    expect([...new Uint8Array(await optimized.blob.arrayBuffer())]).not.toContain(0xe1);
  });
});
