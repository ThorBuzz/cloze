import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowDownToLine, CircleAlert, Save, Shield, SlidersHorizontal, Trash2 } from "lucide-react";
import { api, downloadTextFile } from "@/components/api";
import { authClient } from "@/lib/auth-client";
import { exportAnki } from "@/lib/export";
import { LLM_MODELS } from "@/lib/llm/provider";
import { Button, ErrorMessage, Field, LoadingState, PageHeader, Surface } from "@/components/ui";

export function SettingsPage() {
  const [settings, setSettings] = useState(null);
  const [workspace, setWorkspace] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [deleting, setDeleting] = useState(false);
  const navigate = useNavigate();

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [nextSettings, nextWorkspace] = await Promise.all([api("/api/settings"), api("/api/workspace")]);
      setSettings(nextSettings);
      setWorkspace(nextWorkspace);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load your settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    document.documentElement.classList.toggle("reduce-motion", Boolean(settings?.reduceAnimations));
    return () => document.documentElement.classList.remove("reduce-motion");
  }, [settings?.reduceAnimations]);

  const models = useMemo(() => LLM_MODELS.filter((model) => model.provider === settings?.provider), [settings?.provider]);
  const acceptedCards = useMemo(() => (workspace?.cards ?? []).filter((card) => card.status === "accepted"), [workspace]);

  function update(key, value) {
    setSettings((current) => ({ ...current, [key]: value }));
  }

  async function saveSettings(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const saved = await api("/api/settings", { method: "PUT", body: JSON.stringify(settings) });
      setSettings(saved);
      setNotice("Your preferences have been saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save your settings.");
    } finally {
      setSaving(false);
    }
  }

  async function exportCards() {
    setSaving(true);
    setError("");
    try {
      await api("/api/export", { method: "POST", body: JSON.stringify({ cardIds: acceptedCards.map((card) => card.id) }) });
      downloadTextFile("clozeforge-anki.txt", exportAnki(acceptedCards, settings?.deckName || "ClozeForge"));
      setNotice(`${acceptedCards.length} accepted cards exported.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not export your cards.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteData() {
    const confirmation = window.prompt("This permanently removes all ClozeForge data for this account. Type DELETE to continue.");
    if (confirmation !== "DELETE") return;
    setDeleting(true);
    setError("");
    try {
      await api("/api/account", { method: "DELETE", body: JSON.stringify({ confirm: "DELETE" }) });
      await authClient.signOut();
      navigate("/sign-in", { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete your account data.");
    } finally {
      setDeleting(false);
    }
  }

  if (loading) return <LoadingState label="Loading your settings" />;
  if (!settings) return <><ErrorMessage onRetry={load}>{error || "Settings are not available."}</ErrorMessage></>;

  return (
    <>
      <PageHeader eyebrow="Make it yours" title="Settings" description="Choose the defaults that make card creation work for you." />
      <ErrorMessage onRetry={load}>{error}</ErrorMessage>
      {notice && <div className="notice notice--success" role="status">{notice}</div>}
      <form className="settings-layout" onSubmit={saveSettings}>
        <Surface>
          <div className="section-heading"><span className="section-icon"><SlidersHorizontal size={17} /></span><div><h2>Generation defaults</h2><p>These preferences are used when you create a new set.</p></div></div>
          <div className="form-stack">
            <Field label="Default Anki deck name" value={settings.deckName} onChange={(event) => update("deckName", event.target.value)} maxLength={120} required />
            <label className="field">
              <span className="field-label">AI provider</span>
              <select className="input" value={settings.provider} onChange={(event) => {
                const provider = event.target.value;
                update("provider", provider);
                const nextModel = LLM_MODELS.find((model) => model.provider === provider);
                if (nextModel) update("model", nextModel.id);
              }}>
                <option value="gemini">Google Gemini</option>
                <option value="anthropic">Anthropic Claude</option>
              </select>
            </label>
            <label className="field">
              <span className="field-label">Default model</span>
              <select className="input" value={settings.model} onChange={(event) => update("model", event.target.value)}>
                {models.map((model) => <option value={model.id} key={model.id}>{model.label}</option>)}
              </select>
            </label>
          </div>
        </Surface>

        <Surface>
          <div className="section-heading"><span className="section-icon"><Shield size={17} /></span><div><h2>Comfort and privacy</h2><p>Adjust motion and onboarding preferences.</p></div></div>
          <label className="check-option check-option--panel">
            <input type="checkbox" checked={settings.reduceAnimations} onChange={(event) => update("reduceAnimations", event.target.checked)} />
            <span><strong>Reduce animations</strong><small>Use fewer motion effects throughout the app.</small></span>
          </label>
          <label className="check-option check-option--panel">
            <input type="checkbox" checked={settings.privacyBannerDismissed} onChange={(event) => update("privacyBannerDismissed", event.target.checked)} />
            <span><strong>Dismiss privacy reminder</strong><small>Remember that you have reviewed the source privacy reminder.</small></span>
          </label>
          <div className="settings-save"><Button type="submit" loading={saving}><Save size={16} /> Save preferences</Button></div>
        </Surface>

        <Surface>
          <div className="section-heading"><span className="section-icon"><ArrowDownToLine size={17} /></span><div><h2>Export accepted cards</h2><p>Download a tab-separated file ready to import into Anki.</p></div></div>
          <div className="export-summary"><strong>{acceptedCards.length}</strong><span>accepted {acceptedCards.length === 1 ? "card" : "cards"} ready to export</span></div>
          <Button type="button" variant="secondary" onClick={exportCards} disabled={!acceptedCards.length || saving}><ArrowDownToLine size={16} /> Download Anki file</Button>
        </Surface>

        <Surface className="danger-panel">
          <div className="section-heading"><span className="section-icon section-icon--danger"><CircleAlert size={17} /></span><div><h2>Delete your data</h2><p>Remove your saved sources, cards, decks, settings, and training examples.</p></div></div>
          <div className="danger-footer">
            <span className="field-hint">This action cannot be undone. Your sign-in identity will remain active.</span>
            <Button type="button" variant="danger" onClick={deleteData} loading={deleting}><Trash2 size={16} /> Delete saved data</Button>
          </div>
        </Surface>
      </form>
    </>
  );
}
