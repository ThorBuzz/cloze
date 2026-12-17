"use client";

import { startTransition, useEffect, useState } from "react";
import { addTransitionType } from "react";
import { useRouter } from "next/navigation";
import { SignedInShell } from "@/components/signed-in-shell";
import { authenticatedFetch } from "@/lib/auth-client";
import { Tabs, Button, Input, DeckTile, Card, Skeleton, ErrorState, EmptyState } from "@/components/ui";

export default function DecksPage() {
  const router = useRouter();
  const [tab,setTab]=useState("decks"); const [decks,setDecks]=useState<any[]>([]); const [cards,setCards]=useState<any[]>([]); const [sources,setSources]=useState<any[]>([]); const [state,setState]=useState<"loading"|"ready"|"error">("loading"); const [search,setSearch]=useState("");
  const load=()=>{setState("loading");authenticatedFetch("/api/decks").then(async(r)=>{if(!r.ok)throw new Error();setDecks(await r.json())}).catch(()=>setState("error"));authenticatedFetch("/api/workspace").then(async(r)=>{if(!r.ok)throw new Error();const d=await r.json();setCards(d.cards??[]);setSources(d.sources??[]);setState("ready")}).catch(()=>setState("error"));};useEffect(load,[]);
  const navigate = (href: string) => startTransition(() => { addTransitionType("overlap"); router.push(href); });
  return <SignedInShell title="Decks"><div className="page-heading"><div><h1>Library</h1><p>Decks, cards, and source material</p></div><Button onClick={()=>navigate("/create")}>New session</Button></div><Tabs items={[{id:"decks",label:"Decks"},{id:"cards",label:"All cards"},{id:"sources",label:"Sources"}]} value={tab} onChange={setTab}/>
  {state=== "loading"?<Skeleton rows={4}/>:state=== "error"?<ErrorState onRetry={load}/>:tab=== "decks"?<><div style={{margin:"16px 0"}}><Input placeholder="Search decks" value={search} onChange={(e)=>setSearch(e.target.value)} /></div><div className="deck-grid">{decks.filter((d)=>d.name.toLowerCase().includes(search.toLowerCase())).map((deck)=><DeckTile key={deck.id} name={deck.name} description={deck.description} drafts={cards.filter((c)=>c.deckId===deck.id&&c.status=== "draft").length} accepted={cards.filter((c)=>c.deckId===deck.id&&c.status=== "accepted").length} href={`/decks/${deck.id}`} />)}{decks.length===0&&<EmptyState title="No decks yet"/>}</div></>:tab=== "cards"?<div className="page-grid">{cards.map((card)=><Card key={card.id}><strong>{card.status}</strong><p>{card.text}</p></Card>)}</div>:<div className="page-grid">{sources.map((source)=><Card key={source.id}><strong>{source.title}</strong></Card>)}</div>}
  </SignedInShell>;
}
