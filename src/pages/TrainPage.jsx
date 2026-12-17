import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { BookOpen, ChevronDown, Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import { api } from "@/components/api";
import { Button, EmptyState, ErrorMessage, Field, LoadingState, PageHeader, Surface, TextAreaField } from "@/components/ui";

const tabs = [
  { id: "examples", label: "Gold examples" },
  { id: "rules", label: "Generation rules" },
  { id: "inspector", label: "Prompt inspector" },
];

export function TrainPage() {
  const [params, setParams] = useSearchParams();
  const activeTab = tabs.some((tab) => tab.id === params.get("tab")) ? params.get("tab") : "examples";
  const [examples, setExamples] = useState([]);
  const [rules, setRules] = useState("");
  const [inspector, setInspector] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [exampleInput, setExampleInput] = useState("");
  const [exampleText, setExampleText] = useState("");
  const [exampleExtra, setExampleExtra] = useState("");
  const [exampleNote, setExampleNote] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [nextExamples, nextRules] = await Promise.all([api("/api/gold"), api("/api/rules")]);
      setExamples(nextExamples);
      setRules(nextRules.content || "");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load your AI training data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    try {
      const stored = localStorage.getItem("clozeforge-last-prompt");
      setInspector(stored ? JSON.parse(stored) : null);
    } catch (cause) {
      setError(cause instanceof Error ? `The saved prompt could not be read: ${cause.message}` : "The saved prompt could not be read.");
    }
  }, []);

  async function saveRules() {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api("/api/rules", { method: "PUT", body: JSON.stringify({ content: rules }) });
      setNotice("Generation rules saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save your rules.");
    } finally {
      setSaving(false);
    }
  }

  async function resetRules() {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const updated = await api("/api/rules", { method: "PUT", body: JSON.stringify({ reset: true }) });
      setRules(updated.content);
      setNotice("Default rules restored.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not restore the default rules.");
    } finally {
      setSaving(false);
    }
  }

  async function saveExample(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api("/api/gold", {
        method: "POST",
        body: JSON.stringify({ inputSnippet: exampleInput, cardText: exampleText, cardExtra: exampleExtra, note: exampleNote }),
      });
      setExampleInput("");
      setExampleText("");
      setExampleExtra("");
      setExampleNote("");
      setNotice("Gold example saved.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save this example.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteExample(id) {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api("/api/gold", { method: "DELETE", body: JSON.stringify({ id }) });
      setExamples((current) => current.filter((example) => example.id !== id));
      setNotice("Example removed.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not remove this example.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader eyebrow="Shape better drafts" title="Train your AI" description="Give card generation clear rules and examples of the quality you expect." />
      <div className="filter-tabs" role="tablist" aria-label="AI training sections">
        {tabs.map((tab) => (
          <button type="button" role="tab" aria-selected={activeTab === tab.id} className={`filter-tab${activeTab === tab.id ? " is-active" : ""}`} onClick={() => setParams({ tab: tab.id })} key={tab.id}>{tab.label}</button>
        ))}
      </div>
      <ErrorMessage onRetry={load}>{error}</ErrorMessage>
      {notice && <div className="notice notice--success" role="status">{notice}</div>}
      {loading ? <LoadingState label="Loading training settings" /> : (
        <>
          {activeTab === "examples" && (
            <div className="training-layout">
              <Surface>
                <div className="section-heading"><div><h2>Gold examples</h2><p>Show the AI what a strong card looks like.</p></div><span className="count-badge">{examples.length}</span></div>
                {examples.length ? (
                  <div className="example-list">
                    {examples.map((example) => (
                      <article className="example-card" key={example.id}>
                        <div className="example-card-heading"><strong>{example.note || "Gold example"}</strong><button className="icon-button icon-button--danger" aria-label="Delete example" onClick={() => deleteExample(example.id)} disabled={saving}><Trash2 size={15} /></button></div>
                        <p className="example-snippet">{example.inputSnippet}</p>
                        <p className="example-card-text">{example.cardText}</p>
                        {example.cardExtra && <p className="example-extra">{example.cardExtra}</p>}
                      </article>
                    ))}
                  </div>
                ) : <EmptyState icon={BookOpen} title="No examples saved" detail="Add one or save a reviewed card as an example." />}
              </Surface>
              <Surface>
                <div className="section-heading"><div><h2>Add an example</h2><p>Pair a source passage with a polished card.</p></div></div>
                <form className="form-stack" onSubmit={saveExample}>
                  <Field label="Label (optional)" value={exampleNote} onChange={(event) => setExampleNote(event.target.value)} maxLength={120} placeholder="e.g. Clear clinical pivot" />
                  <TextAreaField label="Source snippet" required value={exampleInput} onChange={(event) => setExampleInput(event.target.value)} rows={4} />
                  <TextAreaField label="Cloze card" required value={exampleText} onChange={(event) => setExampleText(event.target.value)} rows={4} />
                  <TextAreaField label="Extra notes" required value={exampleExtra} onChange={(event) => setExampleExtra(event.target.value)} rows={3} />
                  <Button type="submit" loading={saving}><Plus size={16} /> Save example</Button>
                </form>
              </Surface>
            </div>
          )}

          {activeTab === "rules" && (
            <Surface>
              <div className="section-heading"><div><h2>Your generation rules</h2><p>These instructions guide the shape and quality of every draft.</p></div></div>
              <TextAreaField label="Rules" value={rules} onChange={(event) => setRules(event.target.value)} rows={18} />
              <div className="panel-footer">
                <Button variant="ghost" onClick={resetRules} loading={saving}><RotateCcw size={15} /> Restore defaults</Button>
                <Button onClick={saveRules} loading={saving}><Save size={16} /> Save rules</Button>
              </div>
            </Surface>
          )}

          {activeTab === "inspector" && (
            <Surface>
              <div className="section-heading"><div><h2>Latest generation prompt</h2><p>Inspect the instructions and examples sent with your latest card generation.</p></div></div>
              {inspector?.systemPrompt ? (
                <>
                  <div className="inspector-meta">Generated {formatDate(inspector.createdAt)} · {inspector.injectedExamples?.length || 0} examples</div>
                  <details className="prompt-details" open>
                    <summary>System prompt <ChevronDown size={15} /></summary>
                    <pre>{inspector.systemPrompt}</pre>
                  </details>
                  {inspector.injectedExamples?.length > 0 && <div className="injected-list"><h3>Injected gold examples</h3>{inspector.injectedExamples.map((example, index) => <article key={`${index}-${example.id || "example"}`}><strong>{example.note || `Example ${index + 1}`}</strong><p>{example.cardText}</p></article>)}</div>}
                </>
              ) : <EmptyState title="No prompt to inspect yet" detail="Generate a card set to see the exact prompt and examples used." />}
            </Surface>
          )}
        </>
      )}
    </>
  );
}

function formatDate(value) {
  if (!value) return "just now";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "recently" : date.toLocaleString();
}
