import type { Card } from "@/lib/schemas";

const clozePattern = /\{\{c(\d+)::(.*?)(?:::(.*?))?\}\}/g;

export function parseClozes(text: string) {
  return [...text.matchAll(clozePattern)].map((match) => ({
    index: Number(match[1]),
    answer: match[2].trim(),
    hint: match[3]?.trim() ?? "",
    raw: match[0],
  }));
}

export function previewClozes(text: string, side: "front" | "back", active = 1) {
  return text.replace(clozePattern, (_match, index: string, answer: string, hint?: string) => {
    if (side === "back" || Number(index) !== active) return answer.trim();
    return hint?.trim() ? `[${hint.trim()}]` : "[...]";
  });
}

function visibleText(text: string) {
  return text.replace(clozePattern, " ").replace(/\{\{[^}]*\}\}?/g, " ");
}

function wordSet(text: string) {
  return new Set(text.toLowerCase().match(/[a-z0-9]+/g) ?? []);
}

function similarity(left: string, right: string) {
  const leftWords = wordSet(left);
  const rightWords = wordSet(right);
  if (!leftWords.size || !rightWords.size) return 0;
  const overlap = [...leftWords].filter((word) => rightWords.has(word)).length;
  return overlap / new Set([...leftWords, ...rightWords]).size;
}

export function lintCard(
  card: Pick<Card, "text" | "extra" | "sourceQuote">,
  existing: Array<Pick<Card, "text">> = [],
) {
  const flags: string[] = [];
  const clozes = parseClozes(card.text);
  const outsideClozes = card.text.replace(clozePattern, "");

  if (/\{\{|\}\}/.test(outsideClozes)) {
    flags.push("Invalid or unbalanced cloze syntax");
  }
  if (clozes.length === 0) flags.push("No cloze present");
  if (clozes.some((cloze) => cloze.answer.split(/\s+/).filter(Boolean).length > 6)) {
    flags.push("Cloze longer than 6 words");
  }

  const indexes = [...new Set(clozes.map((cloze) => cloze.index))].sort((a, b) => a - b);
  if (indexes.some((index, position) => index !== position + 1)) {
    flags.push("Cloze numbering gap");
  }
  if (visibleText(card.text).trim().split(/\s+/).filter(Boolean).length < 8) {
    flags.push("Fewer than 8 visible words");
  }
  if (!card.extra.trim()) flags.push("Missing extra");

  const drugSuffix = /(?:pril|sartan|olol|mycin|cillin|cycline|azole|quine|mab|nib|caine|vir)$/i;
  const drugNames = /\b(amoxicillin|artemether|lumefantrine|artesunate|quinine|metformin|insulin|warfarin|heparin|furosemide|ceftriaxone|penicillin|doxycycline|rifampicin|paracetamol)\b/i;
  const hasBareDrug = clozes.some((cloze) => {
    const answer = cloze.answer.trim();
    if (!drugSuffix.test(answer) && !drugNames.test(answer)) return false;
    const start = card.text.lastIndexOf(".", card.text.indexOf(cloze.raw));
    const end = card.text.indexOf(".", card.text.indexOf(cloze.raw) + cloze.raw.length);
    const sentence = card.text.slice(start + 1, end < 0 ? undefined : end);
    return !/\b(indication|indicated|mechanism|adverse|side effect|contraindicat\w*|inhibits?|blocks?|activates?|first-line|used to treat)\b/i.test(sentence);
  });
  if (hasBareDrug) {
    flags.push("Check drug cloze context");
  }
  if (existing.some((item) => similarity(card.text, item.text) >= 0.82)) {
    flags.push("Duplicate or near-duplicate card");
  }
  if (!card.sourceQuote.trim()) flags.push("Missing source quote");
  return flags;
}
