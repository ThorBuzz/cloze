import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Check, Eye, Play, RotateCcw } from "lucide-react";
import { api } from "@/components/api";
import { Button, EmptyState, ErrorMessage, LoadingState, PageHeader, Surface } from "@/components/ui";
import { getPracticeContent } from "@/lib/practice";

export function PracticePage() {
  const { id } = useParams();
  const [deck, setDeck] = useState(null);
  const [decks, setDecks] = useState([]);
  const [availableCards, setAvailableCards] = useState([]);
  const [activeDeckId, setActiveDeckId] = useState("all");
  const [allCards, setAllCards] = useState([]);
  const [queue, setQueue] = useState([]);
  const [masteredCount, setMasteredCount] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [workspace, nextDeck] = await Promise.all([
        api("/api/workspace"),
        id ? api(`/api/decks/${encodeURIComponent(id)}`) : api("/api/decks"),
      ]);
      const savedCards = workspace.cards.filter((card) => card.status === "accepted");
      const deckCards = id
        ? savedCards.filter((card) => (card.deckId || "inbox") === id)
        : savedCards;
      setDeck(id ? nextDeck : { id: "all", name: "All decks" });
      setDecks(id ? [] : nextDeck);
      setAvailableCards(savedCards);
      setActiveDeckId(id || "all");
      setAllCards(deckCards);
      setQueue(deckCards);
      setMasteredCount(0);
      setRevealed(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load this deck for practice.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  const currentCard = queue[0];
  const content = useMemo(
    () => currentCard ? getPracticeContent(currentCard) : null,
    [currentCard],
  );
  const progress = allCards.length ? Math.round((masteredCount / allCards.length) * 100) : 0;
  const activeDeckName = id
    ? deck?.name
    : activeDeckId === "all"
      ? "All decks"
      : decks.find((item) => item.id === activeDeckId)?.name || "Selected deck";
  const exitPath = id ? `/decks/${encodeURIComponent(id)}` : "/decks";

  function selectDeck(nextDeckId) {
    const selectedCards = nextDeckId === "all"
      ? availableCards
      : availableCards.filter((card) => (card.deckId || "inbox") === nextDeckId);
    setActiveDeckId(nextDeckId);
    setAllCards(selectedCards);
    setQueue(selectedCards);
    setMasteredCount(0);
    setRevealed(false);
  }

  const rateCard = useCallback((needsAnotherLook) => {
    if (!needsAnotherLook) setMasteredCount((count) => count + 1);
    setQueue((current) => {
      if (!current.length) return current;
      const [card, ...remaining] = current;
      if (needsAnotherLook) return [...remaining, card];
      return remaining;
    });
    setRevealed(false);
  }, []);

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || target.matches("input, textarea, select, button, a"))) return;

      if (event.code === "Space" && currentCard && !revealed) {
        event.preventDefault();
        setRevealed(true);
      } else if (revealed && event.key === "1") {
        event.preventDefault();
        rateCard(true);
      } else if (revealed && event.key === "2") {
        event.preventDefault();
        rateCard(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [currentCard, rateCard, revealed]);

  function restart() {
    setQueue(allCards);
    setMasteredCount(0);
    setRevealed(false);
  }

  if (loading) return <LoadingState label="Preparing your practice session" />;
  if (!deck) {
    return (
      <>
        <ErrorMessage onRetry={load}>{error || "This deck could not be found."}</ErrorMessage>
        <Button as={Link} to="/decks" variant="secondary"><ArrowLeft size={16} /> All decks</Button>
      </>
    );
  }

  return (
    <>
      {id && <Link to={exitPath} className="back-link"><ArrowLeft size={15} /> {deck.name}</Link>}
      <PageHeader
        title={id ? `${deck.name} practice` : "Practice your cards"}
        description="Recall each answer before revealing it. Your progress here is for this session only."
        actions={<Button as={Link} to={exitPath} variant="secondary">{id ? "Exit practice" : "Browse decks"}</Button>}
      />
      <ErrorMessage onRetry={load}>{error}</ErrorMessage>

      {!id && decks.length > 0 && (
        <div className="practice-session-toolbar">
          <label className="field practice-filter">
            <span className="field-label">Practice set</span>
            <select className="input" value={activeDeckId} onChange={(event) => selectDeck(event.target.value)}>
              <option value="all">All decks · {availableCards.length} cards</option>
              {decks.map((item) => {
                const count = availableCards.filter((card) => (card.deckId || "inbox") === item.id).length;
                return <option value={item.id} key={item.id}>{item.name} · {count} {count === 1 ? "card" : "cards"}</option>;
              })}
            </select>
          </label>
          <p className="practice-set-summary">
            <span>Practicing</span>
            <strong>{activeDeckName}</strong>
            <span>· {allCards.length} {allCards.length === 1 ? "saved card" : "saved cards"}</span>
          </p>
        </div>
      )}

      {!allCards.length ? (
        <Surface>
          <EmptyState
            icon={Play}
            title={id ? "No saved cards to practice" : "Your flashcards are waiting"}
            detail={id
              ? "Cards saved to this deck will appear in practice."
              : "Create and save cards to build a practice session. You can also choose a deck once you have cards."}
            action={(
              <div className="practice-empty-actions">
                {!id && activeDeckId !== "all" && availableCards.length > 0 && (
                  <Button variant="secondary" onClick={() => selectDeck("all")}>Practice all cards</Button>
                )}
                <Button as={Link} to={id ? exitPath : "/create"} variant="secondary">
                  {id ? "Back to deck" : "Create cards"}
                </Button>
              </div>
            )}
          />
        </Surface>
      ) : queue.length ? (
        <>
          <section className="practice-progress" aria-label="Practice progress">
            <div className="practice-progress-label">
              <strong>{masteredCount} of {allCards.length} mastered</strong>
              <span>{queue.length} {queue.length === 1 ? "card" : "cards"} left in this session</span>
            </div>
            <progress className="practice-progress-track" value={progress} max="100">{progress}%</progress>
          </section>

          <Surface className="practice-panel">
            <div className="practice-card-meta">
              <span className="card-category">{currentCard.mainSection}</span>
              <span className="card-category card-category--topic">{currentCard.topic}</span>
              <span className="practice-format">{content.format.replaceAll("_", " ")}</span>
            </div>
            <section className="flashcard-face flashcard-face--front" aria-label="Question side">
              <div className="flashcard-face-heading">
                <span className="practice-side-label">Question</span>
                <span className="flashcard-count">Card {masteredCount + 1} of {allCards.length}</span>
              </div>
              <p className="practice-question">{content.prompt}</p>
              {!revealed && <p className="flashcard-hint">Take a moment to recall the answer.</p>}
            </section>

            {revealed ? (
              <section className="flashcard-face flashcard-face--back" aria-label="Answer side" aria-live="polite">
                <div className="flashcard-face-heading">
                  <span className="practice-side-label">Answer</span>
                  <span className="flashcard-count">Back of card</span>
                </div>
                <p className="practice-answer-text">{content.answer}</p>
                {content.chain.length > 0 && (
                  <ol className="practice-chain">{content.chain.map((step, index) => <li key={`${step}-${index}`}>{step}</li>)}</ol>
                )}
                {content.comparison && (
                  <div className="practice-table-wrap">
                    <table className="practice-table">
                      <thead>
                        <tr>
                          <th scope="col">Feature</th>
                          <th scope="col">{content.comparison.entityA}</th>
                          <th scope="col">{content.comparison.entityB}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {content.comparison.rows.map((row, index) => (
                          <tr key={`${row.attribute}-${index}`}>
                            <th scope="row">{row.attribute}</th>
                            <td>{row.a}</td>
                            <td>{row.b}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {content.details.map((detail, index) => (
                  <p className="practice-detail" key={`${detail}-${index}`}>{detail}</p>
                ))}
                {currentCard.sourceQuote && (
                  <details className="source-quote practice-source">
                    <summary>Review the source passage</summary>
                    <p>{currentCard.sourceQuote}</p>
                  </details>
                )}
              </section>
            ) : (
              <Button className="practice-reveal" size="large" onClick={() => setRevealed(true)}>
                <Eye size={18} /> Show answer <span className="practice-shortcut">Space</span>
              </Button>
            )}

            {revealed && (
              <div className="practice-actions">
                <Button variant="secondary" onClick={() => rateCard(true)}>
                  <RotateCcw size={16} /> Need another look <span className="practice-shortcut">1</span>
                </Button>
                <Button onClick={() => rateCard(false)}>
                  <Check size={16} /> Got it <span className="practice-shortcut">2</span>
                </Button>
              </div>
            )}
          </Surface>
        </>
      ) : (
        <Surface className="practice-complete">
          <span className="practice-complete-icon"><Check size={24} /></span>
          <h2>Deck complete</h2>
          <p>You marked all {allCards.length} {allCards.length === 1 ? "card" : "cards"} as known. Anything you asked to see again was revisited.</p>
          <div className="practice-actions">
            <Button onClick={restart}><RotateCcw size={16} /> Practice again</Button>
            <Button as={Link} to={`/decks/${encodeURIComponent(id)}`} variant="secondary">Back to deck</Button>
          </div>
        </Surface>
      )}
    </>
  );
}
