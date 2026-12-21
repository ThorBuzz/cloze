import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  ArrowDownToLine,
  Check,
  CircleHelp,
  CircleX,
  FileText,
  Pencil,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { api, downloadTextFile, workspacePayload } from "@/components/api";
import { exportAnki } from "@/lib/export";
import { Button, EmptyState, ErrorMessage, LoadingState, PageHeader, Surface, TextAreaField } from "@/components/ui";

const filters = [
  { value: "all", label: "All cards" },
  { value: "accepted", label: "Saved" },
  { value: "draft", label: "Needs review" },
  { value: "rejected", label: "Rejected" },
];

export function ReviewPage() {
  const [params, setParams] = useSearchParams();
  const filter = params.get("status") || "all";
  const sourceId = params.get("sourceId");
  const deckId = params.get("deckId") || params.get("deck");
  const [workspace, setWorkspace] = useState(null);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState("");
  const [activeCardId, setActiveCardId] = useState("");
  const [editText, setEditText] = useState("");
  const [editExtra, setEditExtra] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [nextWorkspace, nextSettings] = await Promise.all([
        api("/api/workspace"),
        api("/api/settings"),
      ]);
      setWorkspace(nextWorkspace);
      setSettings(nextSettings);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load your cards.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const sourceMap = useMemo(() => new Map((workspace?.sources ?? []).map((source) => [source.id, source])), [workspace]);
  const cards = useMemo(() => {
    const allCards = workspace?.cards ?? [];
    return allCards.filter((card) =>
      (filter === "all" || card.status === filter)
        && (!sourceId || card.sourceId === sourceId)
        && (!deckId || (card.deckId || "inbox") === deckId),
    );
  }, [deckId, filter, sourceId, workspace]);
  const activeCard = cards.find((card) => card.id === activeCardId) || cards[0];

  const persistCards = useCallback(async (nextCards, message) => {
    if (!workspace) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api("/api/workspace", { method: "PUT", body: JSON.stringify(workspacePayload({ ...workspace, cards: nextCards })) });
      setWorkspace({ ...workspace, cards: nextCards });
      setNotice(message);
      setEditingId("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save your card changes.");
    } finally {
      setBusy(false);
    }
  }, [workspace]);

  const updateCard = useCallback((cardId, changes, message) => {
    if (!workspace) return;
    const nextCards = workspace.cards.map((card) => card.id === cardId ? { ...card, ...changes } : card);
    void persistCards(nextCards, message);
  }, [persistCards, workspace]);

  const beginEdit = useCallback((card) => {
    setEditingId(card.id);
    setEditText(card.text);
    setEditExtra(card.extra);
  }, []);

  function saveEdit(card) {
    updateCard(card.id, {
      text: editText,
      extra: editExtra,
      ...(card.formatData ? { format: null, formatData: null } : {}),
    }, "Card changes saved.");
  }

  const saveExample = useCallback(async (card) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api("/api/gold", {
        method: "POST",
        body: JSON.stringify({
          inputSnippet: card.sourceQuote,
          cardText: card.text,
          cardExtra: card.extra,
          note: "Saved from card review",
        }),
      });
      setNotice("Added to your gold examples.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save this example.");
    } finally {
      setBusy(false);
    }
  }, []);

  async function deleteCard(card) {
    if (!window.confirm("Delete this card permanently? This cannot be undone.")) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(`/api/cards/${encodeURIComponent(card.id)}`, { method: "DELETE" });
      setWorkspace((current) => current
        ? { ...current, cards: current.cards.filter((item) => item.id !== card.id) }
        : current);
      setActiveCardId((current) => current === card.id ? "" : current);
      setEditingId((current) => current === card.id ? "" : current);
      setNotice("Card deleted.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete this card.");
    } finally {
      setBusy(false);
    }
  }

  async function exportAccepted() {
    const accepted = cards.filter((card) => card.status === "accepted");
    if (!accepted.length) return;
    setBusy(true);
    setError("");
    try {
      await api("/api/export", { method: "POST", body: JSON.stringify({ cardIds: accepted.map((card) => card.id) }) });
      downloadTextFile("clozeforge-anki.txt", exportAnki(accepted, settings?.deckName || "ClozeForge"));
      setNotice(`${accepted.length} saved ${accepted.length === 1 ? "card" : "cards"} exported.`);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not export these cards.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    function handleKeyDown(event) {
      if (busy || editingId || !activeCard || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || target.matches("input, textarea, select, button, a"))) return;

      const key = event.key.toLowerCase();
      if (key === "a" && activeCard.status !== "accepted") {
        event.preventDefault();
        updateCard(activeCard.id, { status: "accepted" }, "Card saved.");
      } else if (key === "r" && activeCard.status === "draft") {
        event.preventDefault();
        updateCard(activeCard.id, { status: "rejected" }, "Card rejected.");
      } else if (key === "e") {
        event.preventDefault();
        beginEdit(activeCard);
      } else if (key === "s") {
        event.preventDefault();
        void saveExample(activeCard);
      } else if (key === "j" || key === "k") {
        event.preventDefault();
        const index = cards.findIndex((card) => card.id === activeCard.id);
        const nextIndex = key === "j" ? Math.min(cards.length - 1, index + 1) : Math.max(0, index - 1);
        const nextCard = cards[nextIndex];
        setActiveCardId(nextCard.id);
        document.getElementById(`review-card-${nextCard.id}`)?.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeCard, beginEdit, busy, cards, editingId, saveExample, updateCard]);

  return (
    <>
      <PageHeader
        title="Manage your cards"
        description="Browse saved cards, edit them, or delete anything you don't want."
        actions={<Button variant="secondary" onClick={exportAccepted} disabled={busy || !cards.some((card) => card.status === "accepted")}><ArrowDownToLine size={16} /> Export saved cards</Button>}
      />
      {(sourceId || deckId) && <button className="text-button source-clear" onClick={() => setParams((current) => { const next = new URLSearchParams(current); next.delete("sourceId"); next.delete("deckId"); next.delete("deck"); return next; })}><X size={14} /> Clear {sourceId ? "source" : "deck"} filter</button>}
      {filter === "draft" && cards.length > 0 && <p className="keyboard-hint">Shortcuts: <kbd>A</kbd> accept · <kbd>R</kbd> reject · <kbd>E</kbd> edit · <kbd>S</kbd> save example · <kbd>J</kbd>/<kbd>K</kbd> navigate</p>}
      <div className="filter-tabs" role="tablist" aria-label="Filter cards by status">
        {filters.map((item) => (
          <button
            type="button"
            role="tab"
            aria-selected={filter === item.value}
            className={`filter-tab${filter === item.value ? " is-active" : ""}`}
            onClick={() => setParams((current) => { const next = new URLSearchParams(current); next.set("status", item.value); return next; })}
            key={item.value}
          >{item.label}</button>
        ))}
      </div>
      <ErrorMessage onRetry={load}>{error}</ErrorMessage>
      {notice && <div className="notice notice--success" role="status">{notice}</div>}
      {loading ? <LoadingState label="Gathering your cards" /> : cards.length ? (
        <div className="review-list">
          {cards.map((card, index) => {
            const source = sourceMap.get(card.sourceId);
            return (
              <Surface className="review-card" id={`review-card-${card.id}`} tabIndex={0} onFocus={() => setActiveCardId(card.id)} onClick={() => setActiveCardId(card.id)} key={card.id}>
                <div className="review-card-top">
                  <div className="review-card-meta">
                    <span className="card-number">Card {index + 1}</span>
                    <span className="card-category">{card.mainSection}</span>
                    <span className="card-category card-category--topic">{card.topic}</span>
                    {card.format && card.format !== "cloze" && <span className="card-category">{card.format.replaceAll("_", " ")}</span>}
                    <span className={`status-pill status-pill--${card.status}`}>{statusLabel(card.status)}</span>
                    {card.needsVerification && !card.verifiedAt && <span className="verify-pill"><CircleHelp size={13} /> Verify</span>}
                  </div>
                  <button className="icon-button" aria-label="Edit card" onClick={() => beginEdit(card)}><Pencil size={16} /></button>
                </div>

                {editingId === card.id ? (
                  <div className="form-stack">
                    <TextAreaField label="Cloze text" value={editText} onChange={(event) => setEditText(event.target.value)} rows={4} />
                    <TextAreaField label="Extra notes" value={editExtra} onChange={(event) => setEditExtra(event.target.value)} rows={3} />
                    <div className="button-row">
                      <Button variant="secondary" onClick={() => setEditingId("")}><X size={15} /> Cancel</Button>
                      <Button onClick={() => saveEdit(card)} loading={busy}><Check size={15} /> Save changes</Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="review-card-text">{card.text}</p>
                    <p className="review-card-extra">{card.extra}</p>
                  </>
                )}

                {source && <p className="review-source"><FileText size={14} /> {source.title}</p>}
                {card.sourceQuote && <details className="source-quote"><summary>View source passage</summary><p>{card.sourceQuote}</p></details>}
                {card.lintFlags?.length > 0 && <div className="lint-flags">{card.lintFlags.map((flag) => <span key={flag}>{flag}</span>)}</div>}
                {card.needsVerification && !card.verifiedAt && <div className="verification-note"><ShieldCheck size={15} /><span>{card.verificationReason || "Confirm this claim against a current source before export."}</span></div>}

                <div className="review-card-actions">
                  <Button size="small" variant="ghost" onClick={() => void saveExample(card)} disabled={busy}><Star size={15} /> Save example</Button>
                  {card.needsVerification && !card.verifiedAt && <Button size="small" variant="ghost" onClick={() => updateCard(card.id, { verifiedAt: new Date().toISOString() }, "Card marked as verified.")} disabled={busy}><ShieldCheck size={15} /> Mark verified</Button>}
                  {card.status === "draft" && <Button size="small" variant="ghost" onClick={() => updateCard(card.id, { status: "rejected" }, "Card rejected.")} disabled={busy}><CircleX size={15} /> Reject</Button>}
                  {card.status === "draft" && <Button size="small" onClick={() => updateCard(card.id, { status: "accepted" }, "Card saved.")} disabled={busy}><Check size={15} /> Save card</Button>}
                  {card.status === "rejected" && <Button size="small" onClick={() => updateCard(card.id, { status: "accepted" }, "Card restored to your saved cards.")} disabled={busy}><Check size={15} /> Restore</Button>}
                  <Button size="small" variant="danger" onClick={() => void deleteCard(card)} disabled={busy}><Trash2 size={15} /> Delete</Button>
                </div>
              </Surface>
            );
          })}
        </div>
      ) : (
        <Surface>
          <EmptyState
            icon={FileText}
            title={filter === "draft" ? "No cards need review" : "No cards in this view"}
            detail={filter === "draft" ? "New cards are saved directly to your selected deck." : "Try another status filter or create some cards first."}
          />
        </Surface>
      )}
    </>
  );
}

function statusLabel(status) {
  return status === "draft" ? "Needs review" : status === "accepted" ? "Saved" : "Rejected";
}
