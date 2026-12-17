"use client";

import { exportAnki } from "@/lib/export";
import type { Card } from "@/lib/schemas";
import { authenticatedFetch } from "@/lib/auth-client";
import { Button } from "@/components/ui";

export function ExportDeck({ cards, deckName, label = "Download Anki .txt" }: { cards: Card[]; deckName: string; label?: string }) {
  const download = async () => {
    const text = exportAnki(cards.filter((card) => card.status === "accepted"), deckName);
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `${deckName.replace(/[^a-z0-9]+/gi,"-").replace(/^-|-$/g,"").toLowerCase() || "clozeforge"}.txt`; anchor.click(); URL.revokeObjectURL(url);
    await authenticatedFetch("/api/export", { method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify({ cardIds: cards.map((card) => card.id) }) });
  };
  return <Button onClick={() => void download()} disabled={!cards.some((card) => card.status === "accepted")}>{label}</Button>;
}
