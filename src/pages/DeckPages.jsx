import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, BookOpen, FolderPlus, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { api } from "@/components/api";
import { Button, EmptyState, ErrorMessage, Field, LoadingState, PageHeader, Surface, TextAreaField } from "@/components/ui";

export function DecksPage() {
  const [params, setParams] = useSearchParams();
  const activeTab = ["cards", "sources"].includes(params.get("tab")) ? params.get("tab") : "decks";
  const [decks, setDecks] = useState([]);
  const [workspace, setWorkspace] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [nextDecks, nextWorkspace] = await Promise.all([api("/api/decks"), api("/api/workspace")]);
      setDecks(nextDecks);
      setWorkspace(nextWorkspace);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load your decks.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const counts = useMemo(() => {
    const result = new Map();
    for (const card of workspace?.cards ?? []) result.set(card.deckId || "inbox", (result.get(card.deckId || "inbox") ?? 0) + 1);
    return result;
  }, [workspace]);

  async function createDeck(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api("/api/decks", { method: "POST", body: JSON.stringify({ name, description: description || null }) });
      setName("");
      setDescription("");
      setShowCreate(false);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create this deck.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteSource(source) {
    if (!window.confirm(`Delete “${source.title}” and its cards? This cannot be undone.`)) return;
    setError("");
    try {
      await api(`/api/sources/${encodeURIComponent(source.id)}`, { method: "DELETE" });
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete this source.");
    }
  }

  const sourceCounts = useMemo(() => {
    const result = new Map();
    for (const card of workspace?.cards ?? []) result.set(card.sourceId, (result.get(card.sourceId) ?? 0) + 1);
    return result;
  }, [workspace]);
  const deckNames = useMemo(() => new Map(decks.map((deck) => [deck.id, deck.name])), [decks]);
  const sourceNames = useMemo(() => new Map((workspace?.sources ?? []).map((source) => [source.id, source.title])), [workspace]);
  const cards = workspace?.cards ?? [];
  const filteredDecks = useMemo(
    () => decks.filter((deck) => deck.name.toLowerCase().includes(search.trim().toLowerCase())),
    [decks, search],
  );
  const sources = useMemo(
    () => [...(workspace?.sources ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [workspace],
  );

  return (
    <>
      <PageHeader
        eyebrow="Organize your work"
        title={activeTab === "sources" ? "Your sources" : activeTab === "cards" ? "All cards" : "Your decks"}
        description={activeTab === "sources"
          ? "Review the material and cards you have saved."
          : activeTab === "cards" ? "Browse every card in your workspace."
            : "Keep related cards together and make review easier to focus."}
        actions={activeTab === "decks"
          ? <Button onClick={() => setShowCreate((visible) => !visible)}><Plus size={17} /> New deck</Button>
          : <Button as={Link} to="/create"><Plus size={17} /> Create cards</Button>}
      />
      <div className="filter-tabs" role="tablist" aria-label="Organize your workspace">
        <button type="button" role="tab" aria-selected={activeTab === "decks"} className={`filter-tab${activeTab === "decks" ? " is-active" : ""}`} onClick={() => setParams({ tab: "decks" })}>Decks</button>
        <button type="button" role="tab" aria-selected={activeTab === "cards"} className={`filter-tab${activeTab === "cards" ? " is-active" : ""}`} onClick={() => setParams({ tab: "cards" })}>All cards</button>
        <button type="button" role="tab" aria-selected={activeTab === "sources"} className={`filter-tab${activeTab === "sources" ? " is-active" : ""}`} onClick={() => setParams({ tab: "sources" })}>Sources</button>
      </div>
      <ErrorMessage onRetry={load}>{error}</ErrorMessage>
      {showCreate && activeTab === "decks" && (
        <Surface className="create-deck-panel">
          <div className="section-heading"><div><h2>Create a deck</h2><p>Give this collection a clear name.</p></div></div>
          <form className="inline-form" onSubmit={createDeck}>
            <Field label="Deck name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required autoFocus />
            <Field label="Description" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={200} />
            <div className="inline-form-actions">
              <Button type="button" variant="ghost" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button type="submit" loading={saving}><FolderPlus size={16} /> Create deck</Button>
            </div>
          </form>
        </Surface>
      )}
      {loading ? <LoadingState /> : activeTab === "sources" ? sources.length ? (
        <Surface className="source-manager">
          <div className="section-heading"><div><h2>Saved material</h2><p>{sources.length} {sources.length === 1 ? "source" : "sources"} in your workspace.</p></div></div>
          <div className="source-manager-list">
            {sources.map((source) => (
              <article className="source-manager-item" key={source.id}>
                <span className="source-icon"><BookOpen size={17} /></span>
                <div className="source-manager-main">
                  <strong>{source.title}</strong>
                  <small>{sourceCounts.get(source.id) ?? 0} cards · {deckNames.get(source.deckId || "inbox") || "Inbox"} · {formatDate(source.createdAt)}</small>
                </div>
                <Link to={`/review?sourceId=${encodeURIComponent(source.id)}`} className="source-manager-action">Review <ArrowRight size={14} /></Link>
                <button className="icon-button icon-button--danger" aria-label={`Delete ${source.title}`} onClick={() => void deleteSource(source)}><Trash2 size={15} /></button>
              </article>
            ))}
          </div>
        </Surface>
      ) : (
        <Surface><EmptyState icon={BookOpen} title="No sources saved" detail="Add notes or upload a document to create your first source." action={<Button as={Link} to="/create" variant="secondary" size="small">Add a source <Plus size={15} /></Button>} /></Surface>
      ) : activeTab === "cards" ? cards.length ? (
        <Surface className="all-cards-panel">
          <div className="section-heading"><div><h2>Card library</h2><p>{cards.length} {cards.length === 1 ? "card" : "cards"} across all decks.</p></div></div>
          <div className="all-cards-list">
            {cards.map((card) => (
              <article className="all-cards-item" key={card.id}>
                <div className="all-cards-copy"><p>{card.text}</p><small>{sourceNames.get(card.sourceId) || "Source unavailable"} · {deckNames.get(card.deckId || "inbox") || "Inbox"}</small></div>
                <span className={`status-pill status-pill--${card.status}`}>{card.status === "draft" ? "Needs review" : card.status}</span>
                <Link to={`/review?deckId=${encodeURIComponent(card.deckId || "inbox")}`} className="source-manager-action">Review <ArrowRight size={14} /></Link>
              </article>
            ))}
          </div>
        </Surface>
      ) : <Surface><EmptyState icon={BookOpen} title="No cards yet" detail="Cards you create will appear here." action={<Button as={Link} to="/create" variant="secondary" size="small">Create cards <Plus size={15} /></Button>} /></Surface> : filteredDecks.length ? (
        <>
          <div className="deck-search"><Field label="Search decks" placeholder="Find a deck" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
        <div className="decks-grid">
          {filteredDecks.map((deck) => (
            <Link to={`/decks/${deck.id}`} className="deck-card" key={deck.id}>
              <span className={`deck-card-mark deck-dot--${deck.colour || "primary"}`}><BookOpen size={19} /></span>
              <span className="deck-card-count">{counts.get(deck.id) ?? 0} cards</span>
              <h2>{deck.name}</h2>
              <p>{deck.description || (deck.isInbox ? "Cards waiting to be organized." : "A focused collection for your studies.")}</p>
              <span className="deck-card-link">Open deck <ArrowRight size={15} /></span>
            </Link>
          ))}
        </div>
        </>
      ) : decks.length ? (
        <Surface><EmptyState icon={BookOpen} title="No matching decks" detail="Try a different search." action={<Button variant="ghost" size="small" onClick={() => setSearch("")}>Clear search</Button>} /></Surface>
      ) : (
        <Surface><EmptyState icon={BookOpen} title="No decks yet" detail="Create a deck to organize your cards by topic or course." /></Surface>
      )}
    </>
  );
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Recently added" : new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(date);
}

export function DeckDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [deck, setDeck] = useState(null);
  const [decks, setDecks] = useState([]);
  const [cards, setCards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [mergeIntoId, setMergeIntoId] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [nextDeck, nextDecks, workspace] = await Promise.all([
        api(`/api/decks/${encodeURIComponent(id)}`),
        api("/api/decks"),
        api("/api/workspace"),
      ]);
      setDeck(nextDeck);
      setName(nextDeck.name);
      setDescription(nextDeck.description || "");
      setDecks(nextDecks);
      setCards(workspace.cards.filter((card) => (card.deckId || "inbox") === id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load this deck.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  async function saveDeck(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const updated = await api(`/api/decks/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: JSON.stringify({ name, description: description || null }),
      });
      setDeck(updated);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save this deck.");
    } finally {
      setSaving(false);
    }
  }

  async function mergeDeck() {
    if (!mergeIntoId) return;
    setSaving(true);
    setError("");
    try {
      await api(`/api/decks/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: JSON.stringify({ mergeIntoId }),
      });
      navigate(`/decks/${encodeURIComponent(mergeIntoId)}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not merge this deck.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteDeck(mode) {
    const action = mode === "delete" ? "permanently delete the cards in" : "move the cards in";
    if (!window.confirm(`This will ${action} “${deck.name}”. Continue?`)) return;
    setSaving(true);
    setError("");
    try {
      await api(`/api/decks/${encodeURIComponent(id)}`, { method: "DELETE", body: JSON.stringify({ mode }) });
      navigate("/decks");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete this deck.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState label="Opening deck" />;
  if (!deck) return <><ErrorMessage onRetry={load}>{error || "This deck could not be found."}</ErrorMessage><Button as={Link} to="/decks" variant="secondary"><ArrowLeft size={16} /> All decks</Button></>;

  return (
    <>
      <Link to="/decks" className="back-link"><ArrowLeft size={15} /> All decks</Link>
      <PageHeader eyebrow={deck.isInbox ? "Unsorted cards" : "Deck"} title={deck.name} description={`${cards.length} ${cards.length === 1 ? "card" : "cards"} in this collection.`} />
      <ErrorMessage onRetry={load}>{error}</ErrorMessage>
      <div className="deck-detail-grid">
        <Surface>
          <div className="section-heading"><div><h2>Deck details</h2><p>Update the name or description.</p></div></div>
          <form className="form-stack" onSubmit={saveDeck}>
            <Field label="Name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} disabled={deck.isInbox} required />
            <TextAreaField label="Description" value={description} onChange={(event) => setDescription(event.target.value)} rows={3} disabled={deck.isInbox} />
            <div><Button type="submit" loading={saving} disabled={deck.isInbox}>Save changes</Button></div>
          </form>
        </Surface>

        {!deck.isInbox && (
          <Surface>
            <div className="section-heading"><div><h2>Manage deck</h2><p>Merge this collection or remove it.</p></div><MoreHorizontal size={17} /></div>
            <div className="form-stack">
              <label className="field">
                <span className="field-label">Move cards into</span>
                <select className="input" value={mergeIntoId} onChange={(event) => setMergeIntoId(event.target.value)}>
                  <option value="">Choose a deck</option>
                  {decks.filter((item) => item.id !== id).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </label>
              <Button variant="secondary" onClick={mergeDeck} disabled={!mergeIntoId || saving}>Merge cards <ArrowRight size={15} /></Button>
              <div className="danger-zone">
                <strong>Delete deck</strong>
                <p>Move its cards to Inbox, or remove the cards permanently.</p>
                <div className="button-row">
                  <Button variant="ghost" size="small" onClick={() => deleteDeck("move")} loading={saving}>Move to Inbox</Button>
                  <Button variant="danger" size="small" onClick={() => deleteDeck("delete")} loading={saving}><Trash2 size={15} /> Delete cards</Button>
                </div>
              </div>
            </div>
          </Surface>
        )}
      </div>

      <Surface className="deck-cards-panel">
        <div className="section-heading"><div><h2>Cards</h2><p>Cards currently in this deck.</p></div><Link to={`/review?deckId=${encodeURIComponent(id)}`} className="subtle-link">Review all <ArrowRight size={14} /></Link></div>
        {cards.length ? (
          <div className="review-list">
            {cards.slice(0, 10).map((card) => (
              <article className="compact-card" key={card.id}>
                <p>{card.text}</p>
                <span className={`status-pill status-pill--${card.status}`}>{card.status}</span>
              </article>
            ))}
            {cards.length > 10 && <p className="field-hint">Showing 10 of {cards.length} cards.</p>}
          </div>
        ) : <EmptyState title="This deck is empty" detail="Create cards from a source, then add them to this deck." action={<Button as={Link} to="/create" variant="secondary" size="small">Create cards <Plus size={15} /></Button>} />}
      </Surface>
    </>
  );
}
