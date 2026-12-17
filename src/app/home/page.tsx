"use client";

import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { SignedInShell } from "@/components/signed-in-shell";
import { authClient, authenticatedFetch } from "@/lib/auth-client";
import { Button, DeckTile, Skeleton, ErrorState } from "@/components/ui";
import { FirstRunGuide } from "@/components/first-run-guide";

export default function HomePage() {
  const router = useRouter();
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
  const acceptedTotal = cards.filter((card) => card.status === "accepted").length;
  const pct = cards.length ? Math.round((acceptedTotal / cards.length) * 100) : 0;
  const name = session.data?.user.name || "Student";
  const firstName = name.split(" ")[0];

  return <><SignedInShell title="Home">
    <div className="home">
      <div className="home-main">
        <header className="home-hero">
          <div><h1>Good to see you, {firstName}</h1><p>Your MDCG Stage 1 study desk</p></div>
          <Button onClick={() => router.push("/create")}>New session</Button>
        </header>

        <nav className="home-chips" aria-label="Shortcuts">
          <a className="cf-chip active" href="/decks">All decks</a>
          <a className="cf-chip" href="/review">Drafts<span className="chip-count">{drafts.length}</span></a>
          <a className="cf-chip" href="/review">Needs checking<span className="chip-count">{needsChecking.length}</span></a>
          <a className="cf-chip" href="/decks?tab=cards">Ready to export<span className="chip-count">{accepted.length}</span></a>
        </nav>

        {state === "loading" && <Skeleton rows={4} />}
        {state === "error" && <ErrorState onRetry={load} />}
        {state === "ready" && <>
          {drafts.length > 0 && <div className="home-continue"><div><strong>Continue reviewing</strong><p>{drafts.length} {drafts.length === 1 ? "draft" : "drafts"} waiting for you</p></div><Button variant="secondary" onClick={() => router.push("/review")}>Review</Button></div>}
          <div className="section-row"><h2>Your decks</h2><a href="/decks">View all</a></div>
          <div className="deck-grid">
            {decks.slice(0, 4).map((deck) => <DeckTile key={deck.id} name={deck.name} description={deck.description} drafts={cards.filter((card) => card.deckId === deck.id && card.status === "draft").length} accepted={cards.filter((card) => card.deckId === deck.id && card.status === "accepted").length} href={`/decks/${deck.id}`} />)}
            <a className="cf-deck-tile cf-deck-new" href="/create"><span className="deck-new-plus" aria-hidden="true">+</span><strong>New session</strong></a>
          </div>
        </>}
      </div>

      {state === "ready" && <aside className="home-aside" aria-label="Study summary">
        <div className="aside-profile"><div className="aside-avatar" aria-hidden="true">{firstName.charAt(0).toUpperCase()}</div><div className="aside-name">{name}</div></div>
        <div className="aside-panel">
          <h3>Cards accepted</h3>
          <div className="ring" style={{ "--pct": pct } as CSSProperties}><div><strong>{pct}%</strong><span>{acceptedTotal} of {cards.length}</span></div></div>
        </div>
        <div className="aside-panel">
          <h3>At a glance</h3>
          <a className="aside-row pink" href="/review"><span>Drafts</span><b>{drafts.length}</b></a>
          <a className="aside-row peach" href="/decks?tab=cards"><span>Not exported</span><b>{accepted.length}</b></a>
          <a className="aside-row lavender" href="/review"><span>Needs checking</span><b>{needsChecking.length}</b></a>
          <a className="aside-row mint" href="/decks"><span>Decks</span><b>{decks.length}</b></a>
        </div>
        <div className="aside-panel">
          <h3>Recent sources</h3>
          {sources.length === 0 && <p className="aside-empty">No sources yet</p>}
          {sources.slice(-4).reverse().map((source) => <div className="aside-source" key={source.id}>{source.title}</div>)}
        </div>
      </aside>}
    </div>
  </SignedInShell><FirstRunGuide open={guideOpen} onClose={() => setGuideOpen(false)} /></>;
}
