import type { Card } from "@/lib/schemas";

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function markdownToHtml(markdown: string) {
  const lines = markdown.replace(/\t/g, " ").replace(/\r\n?/g, "\n").split("\n");
  const rendered: string[] = [];

  for (const line of lines) {
    const listItem = /^\s*[-*]\s+(.+)$/.exec(line);
    if (listItem) {
      rendered.push(`&bull; ${escapeHtml(listItem[1])}<br>`);
      continue;
    }
    if (!line.trim()) {
      rendered.push("<br>");
      continue;
    }
    rendered.push(`${escapeHtml(line)}<br>`);
  }
  return rendered.join("").replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\*(.+?)\*/g, "<em>$1</em>");
}

function textField(value: string) {
  return escapeHtml(value).replace(/\t/g, " ").replace(/\r\n?|\n/g, "<br>").trim();
}

function headerField(value: string) {
  return value.replace(/\t/g, " ").replace(/\r\n?|\n/g, " ").trim();
}

function tagsField(card: Card) {
  const tags = [
    ...card.tags,
    ...(card.mainSection ? [card.mainSection] : []),
    ...(card.topic ? [card.topic] : []),
    card.paper,
    card.discipline,
    ...(card.needsVerification && !card.verifiedAt ? ["verify"] : []),
  ]
    .map((tag) => tag.trim().replace(/\s+/g, "_"))
    .filter(Boolean);
  return [...new Set(tags)].join(" ");
}

export function exportAnki(cards: Card[], deckName: string) {
  const accepted = cards.filter((card) => card.status === "accepted");
  const header = [
    "#separator:tab",
    "#html:true",
    "#notetype:Cloze",
    `#deck:${headerField(deckName)}`,
    "#tags column:3",
    "#guid column:4",
  ];
  const rows = accepted.map((card) => [
    textField(card.text),
    markdownToHtml(card.extra),
    tagsField(card),
    card.id,
  ].join("\t"));
  return [...header, ...rows].join("\n");
}
