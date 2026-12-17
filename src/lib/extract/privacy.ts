const identifierPattern = /\b(?:Mr|Mrs|Ms|Dr)\.?\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?\b|\b(?:Patient|Name)\s*[:#-]?\s*[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?|\b(?:MRN|UHID|Hospital\s*(?:No|Number|ID))\s*[:#-]?\s*[A-Z0-9-]+|\b[A-Z]{2,}\d{4,}\b|\b\d{8,}\b/g;

export function scrubSourceIdentifiers(text: string) {
  return text.replace(identifierPattern, "[redacted]");
}
