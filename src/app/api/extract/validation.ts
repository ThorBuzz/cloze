import { EXTRACT_LIMITS } from "@/lib/extract/config";

export type ExtractImageInput = {
  bytes: Uint8Array;
  mimeType: string;
  marker: string;
};

export class ExtractValidationError extends Error {
  constructor(message: string, public status: 413 | 415) {
    super(message);
    this.name = "ExtractValidationError";
  }
}

function isSupportedImage(bytes: Uint8Array, mimeType: string) {
  if (mimeType === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mimeType === "image/png") return bytes.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, index) => bytes[index] === byte);
  if (mimeType === "image/webp") return String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  return false;
}

export function validateExtractImages(images: ExtractImageInput[]) {
  if (!images.length) throw new ExtractValidationError("Add at least one optimized image to extract.", 415);
  if (images.length > EXTRACT_LIMITS.imagesPerBatch) {
    throw new ExtractValidationError(`Send no more than ${EXTRACT_LIMITS.imagesPerBatch} images per batch.`, 413);
  }
  const totalBytes = images.reduce((total, image) => total + image.bytes.byteLength, 0);
  if (totalBytes > EXTRACT_LIMITS.maxBatchBytes) throw new ExtractValidationError("The image batch exceeds the 8 MB size limit.", 413);
  for (const image of images) {
    if (image.bytes.byteLength > EXTRACT_LIMITS.maxImageBytes) {
      throw new ExtractValidationError("Each optimized image must be 500 KB or smaller.", 413);
    }
    if (!isSupportedImage(image.bytes, image.mimeType)) {
      throw new ExtractValidationError("Only valid JPEG, PNG, or WebP images are accepted.", 415);
    }
    if (!/^--- (?:Page \d+|Slide \d+(?: Image \d+)?|Image \d+) ---$/.test(image.marker)) {
      throw new ExtractValidationError("An image page marker is invalid.", 415);
    }
  }
  return images;
}
