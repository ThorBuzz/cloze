import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Check, Eye, RotateCcw } from "lucide-react";
import { api } from "@/components/api";
import { Button, EmptyState, ErrorMessage, LoadingState, PageHeader, Surface } from "@/components/ui";
import { getPracticeContent } from "@/lib/practice";

export function PracticePage() {
  const { id } = useParams();
  const [deck, setDeck] = useState(null);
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
      const [nextDeck, workspace] = await Promise.all([
        api(`/api/decks/${encodeURIComponent(id)}`),
        api("/api/workspace"),
      ]);
      const savedCards = workspace.cards.filter(
        (card) => (card.deckId || "inbox") === id && card.status === "accepted",
      );
      setDeck(nextDeck);
      setAllCards(savedCards);
      setQueue(savedCards);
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
      <Link to={`/decks/${encodeURIComponent(id)}`} className="back-link"><ArrowLeft size={15} /> {deck.name}</Link>
      <PageHeader
        title={`${deck.name} practice`}
        description="Recall each answer before revealing it. Your progress here is for this session only."
        actions={<Button as={Link} to={`/decks/${encodeURIComponent(id)}`} variant="secondary">Exit practice</Button>}
      />
      <ErrorMessage onRetry={load}>{error}</ErrorMessage>

      {!allCards.length ? (
        <Surface>
          <EmptyState
            title="No saved cards to practice"
            detail="Cards saved to this deck will appear in practice."
            action={<Button as={Link} to={`/decks/${encodeURIComponent(id)}`} variant="secondary">Back to deck</Button>}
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
            <p className="practice-side-label">Question</p>
            <p className="practice-question">{content.prompt}</p>

            {revealed ? (
              <div className="practice-answer" aria-live="polite">
                <p className="practice-side-label">Answer</p>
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
              </div>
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
