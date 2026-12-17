import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock3,
  FileText,
  Plus,
  Sparkles,
} from "lucide-react";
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
  const acceptedCount = cards.filter((card) => card.status === "accepted").length;
  const draftCount = cards.filter((card) => card.status === "draft").length;
  const deckCounts = useMemo(() => {
    const counts = new Map();
    for (const card of cards) counts.set(card.deckId || "inbox", (counts.get(card.deckId || "inbox") ?? 0) + 1);
    return counts;
  }, [cards]);

  return (
    <>
      <PageHeader
        eyebrow="Your study space"
        title="Make every study session count."
        description="Turn trusted notes into clear prompts, then review the cards that matter."
        actions={<Button as={Link} to="/create"><Plus size={17} /> Create cards</Button>}
      />
      {error && <ErrorMessage onRetry={load}>{error}</ErrorMessage>}
      {loading ? <LoadingState /> : (
        <>
          <div className="welcome-strip">
            <div className="welcome-icon"><Sparkles size={20} /></div>
            <div>
              <strong>{settings?.onboardingComplete ? "Start with a source you trust." : "A focused study loop, in three steps."}</strong>
              <p>{settings?.onboardingComplete
                ? "Paste a passage or upload lecture notes to create focused cloze cards."
                : "Add trusted material, review each draft, then export only the cards you accept."}</p>
            </div>
            {!settings?.onboardingComplete
              ? <Button variant="ghost" size="small" onClick={dismissGuide} loading={savingGuide}>Got it</Button>
              : <Link to="/create" className="inline-link">Create a set <ArrowRight size={15} /></Link>}
          </div>

          <section className="stats-grid" aria-label="Workspace summary">
            <Stat icon={FileText} label="Total cards" value={cards.length} />
            <Stat icon={Clock3} label="Ready to review" value={draftCount} />
            <Stat icon={CheckCircle2} label="Accepted" value={acceptedCount} />
            <Stat icon={BookOpen} label="Decks" value={decks.length} />
          </section>

          <div className="dashboard-grid">
            <Surface className="dashboard-panel">
              <div className="section-heading">
                <div><h2>Your decks</h2><p>Keep related cards together.</p></div>
                <Link to="/decks" className="subtle-link">All decks <ArrowRight size={14} /></Link>
              </div>
              {decks.length === 0 ? (
                <EmptyState title="No decks yet" detail="Your Inbox is ready for the first cards you create." />
              ) : (
                <div className="deck-list">
                  {decks.slice(0, 5).map((deck) => (
                    <Link to={`/decks/${deck.id}`} key={deck.id} className="deck-list-item">
                      <span className={`deck-dot deck-dot--${deck.colour || "primary"}`} />
                      <span className="deck-list-name"><strong>{deck.name}</strong><small>{deck.description || (deck.isInbox ? "Your uncategorized cards" : "Study deck")}</small></span>
                      <span className="deck-count">{deckCounts.get(deck.id) ?? 0}</span>
                    </Link>
                  ))}
                </div>
              )}
            </Surface>

            <Surface className="dashboard-panel">
              <div className="section-heading">
                <div><h2>Recent sources</h2><p>Pick up from your latest material.</p></div>
              </div>
              {sources.length === 0 ? (
                <EmptyState
                  title="Your sources will appear here"
                  detail="Add notes or upload a document to get started."
                  action={<Button as={Link} to="/create" variant="secondary" size="small">Add a source <ArrowRight size={14} /></Button>}
                />
              ) : (
                <div className="source-list">
                  {sources.slice(0, 4).map((source) => {
                    const count = cards.filter((card) => card.sourceId === source.id).length;
                    return (
                      <div className="source-list-item" key={source.id}>
                        <span className="source-icon"><FileText size={17} /></span>
                        <span className="source-list-name"><strong>{source.title}</strong><small>{count} {count === 1 ? "card" : "cards"} · {formatDate(source.createdAt)}</small></span>
                        <Link to={`/review?sourceId=${encodeURIComponent(source.id)}`} className="icon-link" aria-label={`Review cards from ${source.title}`}><ArrowRight size={16} /></Link>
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

function Stat({ icon: Icon, label, value }) {
  return (
    <Surface className="stat-card">
      <span className="stat-icon"><Icon size={18} aria-hidden="true" /></span>
      <span className="stat-label">{label}</span>
      <strong className="stat-value">{value}</strong>
    </Surface>
  );
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Recently added" : new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(date);
}
