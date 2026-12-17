"use client";

import { useEffect, useState } from "react";
import { SignedInShell } from "@/components/signed-in-shell";
import { authenticatedFetch } from "@/lib/auth-client";
import { Card, Input, Select, Switch, Button, Skeleton, ErrorState, Dialog } from "@/components/ui";

export default function SettingsPage() {
  const [loading, setLoading] = useState(true); const [error, setError] = useState(false); const [settings, setSettings] = useState<any>(null); const [deleteOpen, setDeleteOpen] = useState(false);
  const load = () => { setLoading(true); setError(false); authenticatedFetch("/api/settings").then(async (response) => { if (!response.ok) throw new Error(); setSettings(await response.json()); setLoading(false); }).catch(() => { setError(true); setLoading(false); }); }; useEffect(load, []);
  const save = async () => { await authenticatedFetch("/api/settings", { method:"PUT", headers:{"content-type":"application/json"}, body:JSON.stringify(settings) }); };
  const deleteData = async () => { await authenticatedFetch("/api/account", { method:"DELETE", headers:{"content-type":"application/json"}, body:JSON.stringify({ confirm:"DELETE" }) }); setDeleteOpen(false); location.href="/sign-in"; };
  return <SignedInShell title="Settings">{loading ? <Skeleton rows={5}/> : error ? <ErrorState onRetry={load}/> : settings && <Card><div className="page-grid"><label>Default deck<Input value={settings.deckName ?? ""} onChange={(event) => setSettings({...settings, deckName:event.target.value})}/></label><label>Model<Select value={settings.model} onChange={(event) => setSettings({...settings, model:event.target.value})}><option value="gemini-3.5-flash-lite">Gemini 3.5 Flash Lite</option><option value="gemini-2.5-flash">Gemini 2.5 Flash</option></Select></label><label>Reduce animations<Switch checked={settings.reduceAnimations} onCheckedChange={(value) => { setSettings({...settings, reduceAnimations:value}); document.documentElement.dataset.reduceMotion=value ? "true":"false"; }} label="Reduce animations" /></label><label>Privacy reminder<Switch checked={!settings.privacyBannerDismissed} onCheckedChange={(value) => setSettings({...settings, privacyBannerDismissed:!value})} label="Privacy reminder" /></label><Button onClick={() => void save()}>Save settings</Button><Button variant="danger" onClick={() => setDeleteOpen(true)}>Delete my data</Button></div></Card>}<Dialog open={deleteOpen} title="Delete my data" onClose={() => setDeleteOpen(false)} actions={<><Button variant="secondary" onClick={() => setDeleteOpen(false)}>Cancel</Button><Button variant="danger" onClick={() => void deleteData()}>Delete</Button></>}><p>This permanently removes your ClozeForge account data.</p></Dialog></SignedInShell>;
}
