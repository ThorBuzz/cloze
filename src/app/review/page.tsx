"use client";

import { startTransition, useEffect, useState } from "react";
import { addTransitionType } from "react";
import { useRouter } from "next/navigation";
import { SignedInShell } from "@/components/signed-in-shell";
import { authenticatedFetch } from "@/lib/auth-client";
import { Button, Badge, ProgressBar, Tabs, Sheet, Skeleton, EmptyState, ErrorState, Stat } from "@/components/ui";

export default function ReviewPage({ searchParams }: { searchParams: Promise<{ deck?: string }> }) {
  const router = useRouter();
  const [cards, setCards] = useState<any[]>([]); const [index, setIndex] = useState(0); const [side, setSide] = useState("front"); const [sourceOpen, setSourceOpen] = useState(false); const [scope, setScope] = useState("all"); const [state, setState] = useState<"loading"|"ready"|"error">("loading");
  const load = () => { setState("loading"); authenticatedFetch("/api/workspace").then(async (response) => { if (!response.ok) throw new Error(); const data = await response.json(); setCards((data.cards ?? []).filter((card: any) => card.status === "draft")); setState("ready"); }).catch(() => setState("error")); };
  useEffect(load, []);
  const card = cards[index];
  const advance = (status: "accepted"|"rejected") => { if (!card) return; setCards((current) => current.map((item) => item.id === card.id ? { ...item, status } : item).filter((item) => item.status === "draft")); setIndex((value) => Math.min(value, Math.max(0, cards.length - 2))); };
  const navigate = (href: string) => startTransition(() => { addTransitionType("overlap"); router.push(href); });
  useEffect(() => { const handler = (event: KeyboardEvent) => { if (event.key.toLowerCase() === "a") advance("accepted"); if (event.key.toLowerCase() === "r") advance("rejected"); if (event.key.toLowerCase() === "j") setIndex((value) => Math.min(cards.length - 1, value + 1)); if (event.key.toLowerCase() === "k") setIndex((value) => Math.max(0, value - 1)); }; window.addEventListener("keydown", handler); return () => window.removeEventListener("keydown", handler); }, [card, cards.length]);
  return <SignedInShell title="Review"><div style={{ height: "calc(100dvh - 60px)", display: "flex", flexDirection: "column" }}>
    <Tabs items={[{ id:"all", label:"All drafts" },{id:"session",label:"This session"},{id:"deck",label:"A deck"}]} value={scope} onChange={setScope} />
    {state === "loading" && <Skeleton rows={3} />}{state === "error" && <ErrorState onRetry={load} />}{state === "ready" && (!card ? <EmptyState title="Review complete" description="There are no draft cards in this scope." action={<Button onClick={() => navigate("/decks")}>Back to Decks</Button>} /> : <>
      <div style={{ flex:1, display:"grid", placeItems:"center", padding:"16px 0", minHeight:0 }}><article className="cf-card" style={{ width:"min(720px,100%)", minHeight:"320px", padding:"24px" }}><div style={{ display:"flex", gap:"8px", marginBottom:"16px" }}><Badge>{card.paper}</Badge><Badge>{card.discipline}</Badge>{card.needsVerification && <Badge tone="warning">Verify</Badge>}</div><Tabs items={[{id:"front",label:"Front"},{id:"back",label:"Back"}]} value={side} onChange={setSide} /><p style={{ fontSize:"var(--cf-text-lg)", lineHeight:1.6 }}>{side === "front" ? card.text : card.extra}</p><Button variant="secondary" onClick={() => setSourceOpen(true)}>View source passage</Button></article></div>
      <ProgressBar value={cards.length ? ((index + 1) / cards.length) * 100 : 100} label="Review progress" /><div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"12px", padding:"12px 0" }}><Button variant="danger" onClick={() => advance("rejected")}>Reject</Button><Button onClick={() => advance("accepted")}>Accept</Button></div><Sheet open={sourceOpen} title="Source passage" onClose={() => setSourceOpen(false)}><p>{card.sourceQuote || "No source passage is available."}</p></Sheet>
    </>)}
  </div></SignedInShell>;
}
