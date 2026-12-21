import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, BookOpen, FolderPlus, Info, Play, Plus, Trash2 } from "lucide-react";
import { api } from "@/components/api";
import { Button, EmptyState, ErrorMessage, Field, LoadingState, PageHeader, Surface, TextAreaField } from "@/components/ui";

export function DecksPage() {
  const [params, setParams] = useSearchParams();
  const activeTab = ["cards", "sources", "folders"].includes(params.get("tab")) ? params.get("tab") : "decks";
  const [decks, setDecks] = useState([]);
  const [boards, setBoards] = useState([]);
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
      const [nextDecks, nextBoards, nextWorkspace] = await Promise.all([
        api("/api/decks"),
        api("/api/boards"),
        api("/api/workspace"),
      ]);
      setDecks(nextDecks);
      setBoards(nextBoards);
      setWorkspace(nextWorkspace);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load your collections.");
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
  const boardCounts = useMemo(() => {
    const result = new Map();
    for (const card of workspace?.cards ?? []) {
      for (const boardId of card.boardIds ?? []) result.set(boardId, (result.get(boardId) ?? 0) + 1);
    }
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

  async function createBoard(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api("/api/boards", { method: "POST", body: JSON.stringify({ name, description: description || null }) });
      setName("");
      setDescription("");
      setShowCreate(false);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create this folder.");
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
  const cards = useMemo(() => workspace?.cards ?? [], [workspace]);
  const filteredDecks = useMemo(
    () => decks.filter((deck) => deck.name.toLowerCase().includes(search.trim().toLowerCase())),
    [decks, search],
  );
  const filteredBoards = useMemo(
    () => boards.filter((board) => board.name.toLowerCase().includes(search.trim().toLowerCase())),
    [boards, search],
  );
  const sources = useMemo(
    () => [...(workspace?.sources ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [workspace],
  );

  return (
    <>
      <PageHeader
        title={activeTab === "sources" ? "Your sources" : activeTab === "cards" ? "All cards" : activeTab === "folders" ? "Your folders" : "Your decks"}
        description={activeTab === "sources"
          ? "Review the material and cards you have saved."
          : activeTab === "cards" ? "Browse every card in your workspace."
            : activeTab === "folders" ? "Collect related cards in custom folders, across any deck."
              : "Keep related cards together and make review easier to focus."}
        actions={activeTab === "decks" || activeTab === "folders"
          ? <Button onClick={() => setShowCreate((visible) => !visible)}><Plus size={17} /> New {activeTab === "folders" ? "folder" : "deck"}</Button>
          : <Button as={Link} to="/create"><Plus size={17} /> Create cards</Button>}
      />
      <div className="filter-tabs" role="tablist" aria-label="Organize your workspace">
        <button type="button" role="tab" aria-selected={activeTab === "decks"} className={`filter-tab${activeTab === "decks" ? " is-active" : ""}`} onClick={() => setParams({ tab: "decks" })}>Decks</button>
        <button type="button" role="tab" aria-selected={activeTab === "folders"} className={`filter-tab${activeTab === "folders" ? " is-active" : ""}`} onClick={() => setParams({ tab: "folders" })}>Folders</button>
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
      {showCreate && activeTab === "folders" && (
        <Surface className="create-deck-panel">
          <div className="section-heading"><div><h2>Create a folder</h2><p>Make a board for a topic, course, or study goal.</p></div></div>
          <form className="inline-form" onSubmit={createBoard}>
            <Field label="Folder name" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required autoFocus />
            <Field label="Description" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={300} />
            <div className="inline-form-actions">
              <Button type="button" variant="ghost" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button type="submit" loading={saving}><FolderPlus size={16} /> Create folder</Button>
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
                <Link to={`/review?sourceId=${encodeURIComponent(source.id)}&status=all`} className="source-manager-action">Manage cards</Link>
                <Link to={`/study-guide/${encodeURIComponent(source.id)}`} className="source-manager-action">Study guide</Link>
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
                <div className="all-cards-copy"><p>{card.text}</p><small>{card.mainSection} · {card.topic} · {sourceNames.get(card.sourceId) || "Source unavailable"} · {deckNames.get(card.deckId || "inbox") || "Inbox"}</small></div>
                <span className={`status-pill status-pill--${card.status}`}>{card.status === "draft" ? "Needs review" : card.status === "accepted" ? "Saved" : "Rejected"}</span>
                <Link to={`/review?deckId=${encodeURIComponent(card.deckId || "inbox")}&status=all`} className="source-manager-action">Manage</Link>
              </article>
            ))}
          </div>
        </Surface>
      ) : <Surface><EmptyState icon={BookOpen} title="No cards yet" detail="Cards you create will appear here." action={<Button as={Link} to="/create" variant="secondary" size="small">Create cards <Plus size={15} /></Button>} /></Surface> : activeTab === "folders" ? filteredBoards.length ? (
        <>
          <div className="deck-search"><Field label="Search folders" placeholder="Find a folder" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
          <div className="folder-grid">
            {filteredBoards.map((board) => {
              const count = boardCounts.get(board.id) ?? 0;
              return (
                <Link to={`/folders/${encodeURIComponent(board.id)}`} className="folder-tile" key={board.id} aria-label={`Open ${board.name}, ${count} ${count === 1 ? "card" : "cards"}`}>
                  <span className="folder-art" aria-hidden="true">
                    <span className="folder-back" />
                    <span className="folder-paper folder-paper--back" />
                    <span className="folder-paper folder-paper--front" />
                    <span className="folder-front">
                      <span className="folder-info"><Info size={15} /></span>
                      <span className="folder-title">{board.name}</span>
                      <span className="folder-count">{count} {count === 1 ? "card" : "cards"}</span>
                      <span className="folder-date">Updated {formatDate(board.updatedAt || board.createdAt)}</span>
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>
        </>
      ) : boards.length ? (
        <Surface><EmptyState icon={BookOpen} title="No matching folders" detail="Try a different search." action={<Button variant="ghost" size="small" onClick={() => setSearch("")}>Clear search</Button>} /></Surface>
      ) : (
        <Surface><EmptyState icon={FolderPlus} title="No folders yet" detail="Create a folder to collect cards across decks by topic, course, or study goal." action={<Button onClick={() => setShowCreate(true)}><FolderPlus size={16} /> Create a folder</Button>} /></Surface>
      ) : filteredDecks.length ? (
        <>
          <div className="deck-search"><Field label="Search decks" placeholder="Find a deck" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
        <div className="decks-grid">
          {filteredDecks.map((deck) => (
            <Link to={`/decks/${deck.id}`} className="deck-card" key={deck.id}>
              <span className="deck-card-mark"><BookOpen size={19} /></span>
              <span className="deck-card-count">{counts.get(deck.id) ?? 0} cards</span>
              <h2>{deck.name}</h2>
              <p>{deck.description || (deck.isInbox ? "Cards waiting to be organized." : "A focused collection for your studies.")}</p>
              <span className="deck-card-link">Open deck</span>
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
  const savedCardCount = cards.filter((card) => card.status === "accepted").length;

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
      <PageHeader
        title={deck.name}
        description={`${cards.length} ${cards.length === 1 ? "card" : "cards"} in this collection.`}
        actions={savedCardCount > 0 && (
          <Button as={Link} to={`/decks/${encodeURIComponent(id)}/practice`}>
            <Play size={16} /> Practice deck <span className="practice-button-count">{savedCardCount}</span>
          </Button>
        )}
      />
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
            <div className="section-heading"><div><h2>Manage deck</h2><p>Merge this collection or remove it.</p></div></div>
            <div className="form-stack">
              <label className="field">
                <span className="field-label">Move cards into</span>
                <select className="input" value={mergeIntoId} onChange={(event) => setMergeIntoId(event.target.value)}>
                  <option value="">Choose a deck</option>
                  {decks.filter((item) => item.id !== id).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </label>
              <Button variant="secondary" onClick={mergeDeck} disabled={!mergeIntoId || saving}>Merge cards</Button>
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
        <div className="section-heading"><div><h2>Cards</h2><p>Cards currently in this deck.</p></div><Link to={`/review?deckId=${encodeURIComponent(id)}&status=all`} className="subtle-link">Manage cards</Link></div>
        {cards.length ? (
          <div className="review-list">
            {cards.slice(0, 10).map((card) => (
              <article className="compact-card" key={card.id}>
                <div className="compact-card-copy">
                  <p>{card.text}</p>
                  <small className="card-category">{card.mainSection} · {card.topic}</small>
                </div>
                <span className={`status-pill status-pill--${card.status}`}>{card.status === "accepted" ? "Saved" : card.status === "draft" ? "Needs review" : "Rejected"}</span>
              </article>
            ))}
            {cards.length > 10 && <p className="field-hint">Showing 10 of {cards.length} cards.</p>}
          </div>
        ) : <EmptyState title="This deck is empty" detail="Create cards from a source, then add them to this deck." action={<Button as={Link} to="/create" variant="secondary" size="small">Create cards <Plus size={15} /></Button>} />}
      </Surface>
    </>
  );
}

export function FolderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [board, setBoard] = useState(null);
  const [workspace, setWorkspace] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showAddCards, setShowAddCards] = useState(false);
  const [editing, setEditing] = useState(false);
  const [search, setSearch] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [nextBoard, nextWorkspace] = await Promise.all([
        api(`/api/boards/${encodeURIComponent(id)}`),
        api("/api/workspace"),
      ]);
      setBoard(nextBoard);
      setWorkspace(nextWorkspace);
      setName(nextBoard.name);
      setDescription(nextBoard.description || "");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load this folder.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  const cards = useMemo(() => workspace?.cards ?? [], [workspace]);
  const folderCards = useMemo(
    () => cards.filter((card) => (card.boardIds ?? []).includes(id)),
    [cards, id],
  );
  const sourceNames = useMemo(
    () => new Map((workspace?.sources ?? []).map((source) => [source.id, source.title])),
    [workspace],
  );
  const availableCards = useMemo(() => {
    const query = search.trim().toLowerCase();
    return cards.filter((card) => !(card.boardIds ?? []).includes(id) && (
      !query
      || card.text.toLowerCase().includes(query)
      || card.topic?.toLowerCase().includes(query)
      || card.mainSection?.toLowerCase().includes(query)
      || sourceNames.get(card.sourceId)?.toLowerCase().includes(query)
    ));
  }, [cards, id, search, sourceNames]);

  async function changeMembership(cardId, action) {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api(`/api/boards/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: JSON.stringify({ membership: { cardId, action } }),
      });
      await load();
      setNotice(action === "add" ? "Card added to folder." : "Card removed from folder.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update this folder.");
    } finally {
      setSaving(false);
    }
  }

  async function saveFolder(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const updated = await api(`/api/boards/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: JSON.stringify({ name, description: description || null }),
      });
      setBoard(updated);
      setEditing(false);
      setNotice("Folder details saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save this folder.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteFolder() {
    if (!window.confirm(`Delete “${board.name}”? Cards in the folder will stay in your library.`)) return;
    setSaving(true);
    setError("");
    try {
      await api(`/api/boards/${encodeURIComponent(id)}`, { method: "DELETE" });
      navigate("/decks?tab=folders");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete this folder.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState label="Opening folder" />;
  if (!board) return <><ErrorMessage onRetry={load}>{error || "This folder could not be found."}</ErrorMessage><Button as={Link} to="/decks?tab=folders" variant="secondary"><ArrowLeft size={16} /> All folders</Button></>;

  return (
    <>
      <Link to="/decks?tab=folders" className="back-link"><ArrowLeft size={15} /> All folders</Link>
      <PageHeader
        title={board.name}
        description={`${folderCards.length} ${folderCards.length === 1 ? "card" : "cards"}${board.description ? ` · ${board.description}` : " in this folder."}`}
        actions={
          <>
            <Button variant="secondary" onClick={() => setShowAddCards((visible) => !visible)}><Plus size={16} /> Add cards</Button>
            <Button variant="ghost" onClick={() => setEditing((visible) => !visible)}>Edit folder</Button>
          </>
        }
      />
      <ErrorMessage onRetry={load}>{error}</ErrorMessage>
      {notice && <div className="notice notice--success" role="status">{notice}</div>}

      {editing && (
        <Surface className="folder-edit-panel">
          <div className="section-heading"><div><h2>Folder details</h2><p>Change the name or description for this collection.</p></div></div>
          <form className="inline-form" onSubmit={saveFolder}>
            <Field label="Folder name" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required />
            <Field label="Description" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={300} />
            <div className="inline-form-actions">
              <Button type="button" variant="ghost" onClick={() => { setEditing(false); setName(board.name); setDescription(board.description || ""); }}>Cancel</Button>
              <Button type="submit" loading={saving}>Save folder</Button>
              <Button type="button" variant="danger" onClick={() => void deleteFolder()} disabled={saving}><Trash2 size={15} /> Delete folder</Button>
            </div>
          </form>
        </Surface>
      )}

      {showAddCards && (
        <Surface className="folder-add-panel">
          <div className="section-heading"><div><h2>Add cards</h2><p>Choose any saved card, regardless of which deck it belongs to.</p></div></div>
          <Field label="Search cards" placeholder="Search by card, topic, or source" value={search} onChange={(event) => setSearch(event.target.value)} />
          <div className="folder-card-list">
            {availableCards.length ? availableCards.map((card) => (
              <article className="folder-card-row" key={card.id}>
                <div className="folder-card-copy">
                  <p>{card.text}</p>
                  <small>{card.mainSection} · {card.topic} · {sourceNames.get(card.sourceId) || "Source unavailable"}</small>
                </div>
                <Button size="small" onClick={() => void changeMembership(card.id, "add")} disabled={saving}><Plus size={15} /> Add</Button>
              </article>
            )) : <EmptyState title={search ? "No matching cards" : "Everything is in this folder"} detail={search ? "Try another search." : "Create or save more cards, then add them here."} />}
          </div>
        </Surface>
      )}

      <Surface className="folder-cards-panel">
        <div className="section-heading"><div><h2>Cards in this folder</h2><p>Cards can also stay in their original deck.</p></div></div>
        {folderCards.length ? (
          <div className="folder-card-list">
            {folderCards.map((card) => (
              <article className="folder-card-row" key={card.id}>
                <div className="folder-card-copy">
                  <p>{card.text}</p>
                  <small>{card.mainSection} · {card.topic} · {sourceNames.get(card.sourceId) || "Source unavailable"}</small>
                </div>
                <Button size="small" variant="ghost" onClick={() => void changeMembership(card.id, "remove")} disabled={saving}>Remove</Button>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState title="This folder is empty" detail="Add saved cards to collect them by topic, course, or study goal." action={<Button variant="secondary" onClick={() => setShowAddCards(true)}><Plus size={16} /> Add cards</Button>} />
        )}
      </Surface>
    </>
  );
}
