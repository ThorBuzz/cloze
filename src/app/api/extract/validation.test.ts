import { describe, expect, it } from "vitest";
import { ExtractValidationError, validateExtractImages } from "./validation";

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0x00]);
const image = (bytes = jpeg, mimeType = "image/jpeg", marker = "--- Page 1 ---") => ({ bytes, mimeType, marker });

describe("extract image validation", () => {
  it("rejects spoofed MIME types using image magic bytes", () => {
    expect(() => validateExtractImages([image(jpeg, "image/png")])).toThrow(ExtractValidationError);
  });

  it("rejects oversize optimized images", () => {
    expect(() => validateExtractImages([image(new Uint8Array(512 * 1024 + 1))])).toThrow(/500 KB/);
  });

  it("rejects batches with too many images", () => {
    expect(() => validateExtractImages(Array.from({ length: 9 }, (_, index) => image(jpeg, "image/jpeg", `--- Page ${index + 1} ---`)))).toThrow(/no more than 8/);
  });
});
