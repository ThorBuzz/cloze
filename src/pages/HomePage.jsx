import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { FileText, Play, Plus } from "lucide-react";
import { api } from "@/components/api";
import { Button, EmptyState, ErrorMessage, LoadingState, PageHeader, Surface } from "@/components/ui";

export function HomePage() {
  const [workspace, setWorkspace] = useState(null);
  const [decks, setDecks] = useState([]);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savingGuide, setSavingGuide] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [nextWorkspace, nextDecks, nextSettings] = await Promise.all([
        api("/api/workspace"),
        api("/api/decks"),
        api("/api/settings"),
      ]);
      setWorkspace(nextWorkspace);
      setDecks(nextDecks);
      setSettings(nextSettings);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load your workspace.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function dismissGuide() {
    setSavingGuide(true);
    setError("");
    try {
      const saved = await api("/api/settings", {
        method: "PUT",
        body: JSON.stringify({ ...settings, onboardingComplete: true }),
      });
      setSettings(saved);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save your onboarding preference.");
    } finally {
      setSavingGuide(false);
    }
  }

  const cards = useMemo(() => workspace?.cards ?? [], [workspace]);
  const sources = useMemo(() => [...(workspace?.sources ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [workspace]);
  const draftCount = cards.filter((card) => card.status === "draft").length;
  const guideCount = sources.filter((source) => source.studyGuide).length;
  const deckCounts = useMemo(() => {
    const counts = new Map();
    for (const card of cards) counts.set(card.deckId || "inbox", (counts.get(card.deckId || "inbox") ?? 0) + 1);
    return counts;
  }, [cards]);

  return (
    <>
      <PageHeader
        title="Your study workspace"
        description="Start with a source, build a focused study guide, and choose how you want to review."
        actions={(
          <>
            <Button as={Link} to="/practice" variant="secondary"><Play size={16} /> Practice cards</Button>
            <Button as={Link} to="/create"><Plus size={17} /> Add study material</Button>
          </>
        )}
      />
      {error && <ErrorMessage onRetry={load}>{error}</ErrorMessage>}
      {loading ? <LoadingState /> : (
        <>
          <div className="welcome-strip">
            <div>
              <strong>{settings?.onboardingComplete ? "Turn a source into your next study session." : "Add your first study source."}</strong>
              <p>{settings?.onboardingComplete
                ? "Create a quick guide, then add a quiz or cloze cards when you’re ready to test yourself."
                : "Paste notes or upload a file to build a focused guide from material you trust."}</p>
            </div>
            {!settings?.onboardingComplete
              ? <Button variant="ghost" size="small" onClick={dismissGuide} loading={savingGuide}>Got it</Button>
              : <Link to="/create" className="inline-link">Add material</Link>}
          </div>

          <section className="stats-grid" aria-label="Workspace summary">
            <Stat label="Sources" value={sources.length} />
            <Stat label="Study guides" value={guideCount} />
            <Stat label="Cards to review" value={draftCount} />
            <Stat label="Card decks" value={decks.length} />
          </section>

          <div className="dashboard-grid">
            <Surface className="dashboard-panel">
              <div className="section-heading">
                <div><h2>Your card decks</h2><p>Keep optional recall cards organized.</p></div>
                <Link to="/decks" className="subtle-link">All decks</Link>
              </div>
              {decks.length === 0 ? (
                <EmptyState title="No decks yet" detail="Your Inbox is ready for the first cards you create." />
              ) : (
                <div className="deck-list">
                  {decks.slice(0, 5).map((deck) => (
                    <Link to={`/decks/${deck.id}`} key={deck.id} className="deck-list-item">
                      <span className="deck-list-name"><strong>{deck.name}</strong><small>{deck.description || (deck.isInbox ? "Your uncategorized cards" : "Study deck")}</small></span>
                      <span className="deck-count">{deckCounts.get(deck.id) ?? 0}</span>
                    </Link>
                  ))}
                </div>
              )}
            </Surface>

            <Surface className="dashboard-panel">
              <div className="section-heading">
                <div><h2>Recent study material</h2><p>Pick up where you left off or make a study guide.</p></div>
              </div>
              {sources.length === 0 ? (
                <EmptyState
                  title="Your sources will appear here"
                  detail="Add notes or upload a document to create your first study guide."
                  action={<Button as={Link} to="/create" variant="secondary" size="small">Add study material</Button>}
                />
              ) : (
                <div className="source-list">
                  {sources.slice(0, 4).map((source) => {
                    const count = cards.filter((card) => card.sourceId === source.id).length;
                    return (
                      <div className="source-list-item" key={source.id}>
                        <span className="source-icon"><FileText size={17} /></span>
                        <span className="source-list-name"><strong>{source.title}</strong><small>{count} {count === 1 ? "card" : "cards"} · {formatDate(source.createdAt)}</small></span>
                        <Link to={`/study-guide/${encodeURIComponent(source.id)}`} className="source-manager-action">Study</Link>
                        {count > 0 && <Link to={`/review?sourceId=${encodeURIComponent(source.id)}`} className="source-manager-action">Cards</Link>}
                      </div>
                    );
                  })}
                </div>
              )}
            </Surface>
          </div>
        </>
      )}
    </>
  );
}

function Stat({ label, value }) {
  return <div className="stat-card"><strong className="stat-value">{value}</strong><span className="stat-label">{label}</span></div>;
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Recently added" : new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(date);
}
