"use client";

import { useEffect, useState } from "react";
import { SignedInShell } from "@/components/signed-in-shell";
import { authClient, authenticatedFetch } from "@/lib/auth-client";
import { Button, Stat, DeckTile, Card, Skeleton, ErrorState } from "@/components/ui";
import { FirstRunGuide } from "@/components/first-run-guide";

export default function HomePage() {
  const session = authClient.useSession();
  const [state, setState] = useState<"loading"|"ready"|"error">("loading");
  const [cards, setCards] = useState<any[]>([]);
  const [decks, setDecks] = useState<any[]>([]);
  const [sources, setSources] = useState<any[]>([]);
  const [guideOpen, setGuideOpen] = useState(false);
  const load = () => { setState("loading"); authenticatedFetch("/api/workspace").then(async (response) => { if (!response.ok) throw new Error(); const data = await response.json(); setCards(data.cards ?? []); setSources(data.sources ?? []); }).catch(() => setState("error")); authenticatedFetch("/api/decks").then(async (response) => { if (response.ok) setDecks(await response.json()); setState("ready"); }).catch(() => setState("error")); };
  useEffect(() => { load(); if (new URLSearchParams(window.location.search).has("guide")) setGuideOpen(true); }, []);
  const drafts = cards.filter((card) => card.status === "draft");
  const accepted = cards.filter((card) => card.status === "accepted" && !card.exportedAt);
  const needsChecking = cards.filter((card) => card.needsVerification && !card.verifiedAt);
  const name = session.data?.user.name || "Student";
  return <><SignedInShell title="Home"><div className="page-heading"><div><h1>Good to see you, {name}</h1><p>Your MDCG Stage 1 study desk</p></div><Button onClick={() => location.href="/create"}>New session</Button></div>
    {state === "loading" && <Skeleton rows={4} />}{state === "error" && <ErrorState onRetry={load} />}{state === "ready" && <>
      {drafts.length > 0 && <Card><div className="section-row"><div><strong>Continue reviewing</strong><p>{drafts.length} drafts waiting</p></div><Button variant="secondary" onClick={() => location.href="/review"}>Review</Button></div></Card>}
      <div className="stats-grid"><Stat label="Drafts" value={drafts.length} href="/review" /><Stat label="Accepted, not exported" value={accepted.length} href="/decks?tab=cards" /><Stat label="Needs checking" value={needsChecking.length} href="/review" /><Stat label="Decks" value={decks.length} href="/decks" /></div>
      <div className="section-row"><h2>Recent decks</h2><a href="/decks">View all</a></div><div className="deck-grid">{decks.slice(0,4).map((deck) => <DeckTile key={deck.id} name={deck.name} description={deck.description} drafts={cards.filter((card) => card.deckId === deck.id && card.status === "draft").length} accepted={cards.filter((card) => card.deckId === deck.id && card.status === "accepted").length} href={`/decks/${deck.id}`} />)}{decks.length === 0 && <div className="empty-list">No decks yet</div>}</div>
      <div className="section-row"><h2>Recent sources</h2></div><div className="page-grid">{sources.slice(-4).reverse().map((source) => <Card key={source.id}><strong>{source.title}</strong></Card>)}</div>
    </>}</SignedInShell><FirstRunGuide open={guideOpen} onClose={() => setGuideOpen(false)} /></>;
}
