"use client";

import { startTransition, useEffect, useState } from "react";
import { addTransitionType } from "react";
import { useRouter } from "next/navigation";
import { SignedInShell } from "@/components/signed-in-shell";
import { authenticatedFetch } from "@/lib/auth-client";
import { Button, Card, Input, Skeleton, ErrorState, EmptyState } from "@/components/ui";

export default function DeckPage({ params }: { params: Promise<{ id:string }> }) {
  const router = useRouter();
  const [id,setId]=useState(""); const [deck,setDeck]=useState<any>(null); const [cards,setCards]=useState<any[]>([]); const [state,setState]=useState<"loading"|"ready"|"error">("loading");
  const load=async()=>{setState("loading");const resolved=await params;setId(resolved.id);try{const deckResponse=await authenticatedFetch(`/api/decks/${resolved.id}`);if(!deckResponse.ok)throw new Error();setDeck(await deckResponse.json());const workspace=await authenticatedFetch("/api/workspace");if(!workspace.ok)throw new Error();const data=await workspace.json();setCards((data.cards??[]).filter((card:any)=>card.deckId===resolved.id));setState("ready")}catch{setState("error")}};useEffect(()=>{void load()},[]);
  const updateDeck=async()=>{if(!deck)return;await authenticatedFetch(`/api/decks/${id}`,{method:"PUT",headers:{"content-type":"application/json"},body:JSON.stringify({name:deck.name,description:deck.description})});};
  const drafts=cards.filter((card)=>card.status=== "draft"); const accepted=cards.filter((card)=>card.status=== "accepted");
  const navigate = (href: string) => startTransition(() => { addTransitionType("overlap"); router.push(href); });
  return (
    <SignedInShell title={deck?.name ?? "Deck"}>
      {state === "loading" ? <Skeleton rows={4} /> : state === "error" ? <ErrorState onRetry={() => void load()} /> : deck ? (
        <>
          <div className="page-heading"><div><h1>{deck.name}</h1><p>{accepted.length} accepted · {drafts.length} drafts</p></div><div><Button onClick={() => navigate("/review?deck=" + id)}>Review {drafts.length} drafts</Button></div></div>
          <Card><div className="page-grid"><label>Deck name<Input value={deck.name} onChange={(event) => setDeck({...deck, name:event.target.value})}/></label><label>Description<Input value={deck.description ?? ""} onChange={(event) => setDeck({...deck, description:event.target.value})}/></label><Button variant="secondary" onClick={() => void updateDeck()} disabled={deck.isInbox}>Save changes</Button></div></Card>
          <div className="page-grid" style={{marginTop:"16px"}}>{cards.map((card) => <Card key={card.id}><strong>{card.status}</strong><p>{card.text}</p></Card>)}</div>
        </>
      ) : <EmptyState title="Deck not found" />}
    </SignedInShell>
  );
}
