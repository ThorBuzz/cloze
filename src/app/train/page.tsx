"use client";

import { useEffect, useState } from "react";
import { SignedInShell } from "@/components/signed-in-shell";
import { authenticatedFetch } from "@/lib/auth-client";
import { Tabs, Textarea, Button, Skeleton, ErrorState, Card } from "@/components/ui";

export default function TrainPage() {
  const [tab, setTab] = useState("examples"); const [loading, setLoading] = useState(true); const [error, setError] = useState(false); const [rules, setRules] = useState(""); const [examples, setExamples] = useState<any[]>([]); const [prompt, setPrompt] = useState("");
  const load = () => { setLoading(true); setError(false); authenticatedFetch("/api/workspace").then(async (response) => { if (!response.ok) throw new Error(); const data = await response.json(); setExamples(data.goldExamples ?? []); setLoading(false); }).catch(() => { setError(true); setLoading(false); }); authenticatedFetch("/api/rules").then(async (response) => { if (response.ok) setRules((await response.json()).content ?? ""); }); };
  useEffect(load, []);
  const saveRules = async () => { await authenticatedFetch("/api/rules", { method:"PUT", headers:{"content-type":"application/json"}, body:JSON.stringify({ content:rules }) }); };
  return <SignedInShell title="Train AI"><Tabs items={[{id:"examples",label:"Gold examples"},{id:"rules",label:"Rules"},{id:"inspector",label:"Prompt inspector"}]} value={tab} onChange={setTab} />{loading ? <Skeleton rows={3}/> : error ? <ErrorState onRetry={load}/> : tab === "examples" ? <div className="page-grid">{examples.map((item) => <Card key={item.id}><strong>{item.note || "Gold example"}</strong><p>{item.cardText}</p></Card>)}</div> : tab === "rules" ? <Card><Textarea value={rules} onChange={(event) => setRules(event.target.value)} /><Button onClick={() => void saveRules()}>Save rules</Button></Card> : <Card><Textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} aria-label="Prompt from latest generation" /><p>Generate cards to replace this placeholder with the exact latest server prompt.</p></Card>}</SignedInShell>;
}
