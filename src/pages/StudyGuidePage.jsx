import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, BookOpen, Check, RotateCcw, Sparkles } from "lucide-react";
import { api, workspacePayload } from "@/components/api";
import { Button, EmptyState, ErrorMessage, LoadingState, PageHeader, Surface } from "@/components/ui";

export function StudyGuidePage() {
  const { id } = useParams();
  const [workspace, setWorkspace] = useState(null);
  const [settings, setSettings] = useState(null);
  const [activeSectionId, setActiveSectionId] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [nextWorkspace, nextSettings] = await Promise.all([api("/api/workspace"), api("/api/settings")]);
      setWorkspace(nextWorkspace);
      setSettings(nextSettings);
      const nextSource = nextWorkspace.sources.find((item) => item.id === id);
      setActiveSectionId(nextSource?.studyGuide?.sections?.[0]?.id || "");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load this study guide.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  const source = useMemo(() => workspace?.sources.find((item) => item.id === id), [id, workspace]);
  const guide = source?.studyGuide;
  const sections = guide?.sections ?? [];
  const highlights = guide?.highlights ?? [];
  const activeSection = sections.find((section) => section.id === activeSectionId) || sections[0];
  const activeHighlights = highlights.filter((highlight) => highlight.sectionId === activeSection?.id);
  const selectedHighlights = highlights.filter((highlight) => highlight.enabled);

  async function updateHighlight(highlight, enabled) {
    if (!workspace || !source?.studyGuide) return;
    setBusy(true);
    setError("");
    setNotice("");
    const updatedSource = {
      ...source,
      studyGuide: {
        ...source.studyGuide,
        highlights: source.studyGuide.highlights.map((item) => item.id === highlight.id ? { ...item, enabled } : item),
      },
    };
    const nextSources = workspace.sources.map((item) => item.id === source.id ? updatedSource : item);
    try {
      await api("/api/workspace", {
        method: "PUT",
        body: JSON.stringify(workspacePayload({ ...workspace, sources: nextSources })),
      });
      setWorkspace({ ...workspace, sources: nextSources });
      setNotice(enabled ? "Highlight restored." : "Highlight removed from your study set.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save your highlight changes.");
    } finally {
      setBusy(false);
    }
  }

  async function analyzeSource() {
    if (!source || !settings) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api("/api/study-guide", {
        method: "POST",
        body: JSON.stringify({
          sourceId: source.id,
          title: source.title,
          text: source.rawText,
          model: settings.model,
          provider: settings.provider,
        }),
      });
      await load();
      setNotice("Study guide created.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The study guide could not be generated.");
    } finally {
      setBusy(false);
    }
  }

  async function makeCards(useHighlights) {
    if (!source) return;
    const text = useHighlights
      ? selectedHighlights.map((highlight) => highlight.sourceQuote).join("\n\n")
      : source.rawText;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await api("/api/generate", {
        method: "POST",
        body: JSON.stringify({
          sourceId: source.id,
          title: source.title,
          text,
          model: settings?.model,
          provider: settings?.provider,
        }),
      });
      setNotice(`${result.cards.length} ${result.cards.length === 1 ? "card was" : "cards were"} saved to this source's deck.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Cards could not be generated.");
    } finally {
      setBusy(false);
    }
  }

  async function createQuiz() {
    if (!source || !selectedHighlights.length) return;
    setBusy(true);
    setError("");
    setNotice("");
    setQuiz(null);
    setQuizSubmitted(false);
    setAnswers({});
    try {
      const result = await api("/api/quiz", {
        method: "POST",
        body: JSON.stringify({
          sourceId: source.id,
          highlightIds: selectedHighlights.map((highlight) => highlight.id),
          model: settings?.model,
          provider: settings?.provider,
        }),
      });
      setQuiz(result.questions);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The quiz could not be generated.");
    } finally {
      setBusy(false);
    }
  }

  function submitQuiz(event) {
    event.preventDefault();
    if (!quiz || quiz.some((_, index) => answers[index] === undefined)) return;
    setQuizSubmitted(true);
  }

  if (loading) return <LoadingState label="Opening your study guide" />;
  if (!source) {
    return (
      <>
        <ErrorMessage onRetry={load}>{error || "This source could not be found."}</ErrorMessage>
        <Button as={Link} to="/decks?tab=sources" variant="secondary"><ArrowLeft size={16} /> Saved sources</Button>
      </>
    );
  }

  const answeredCorrectly = quiz?.reduce((count, question, index) => count + (answers[index] === question.answerIndex ? 1 : 0), 0) ?? 0;
  const highlightTextLength = selectedHighlights.reduce((total, highlight) => total + highlight.sourceQuote.length, 0);

  return (
    <>
      <Link to="/decks?tab=sources" className="back-link"><ArrowLeft size={15} /> Saved sources</Link>
      <PageHeader
        title={source.title}
        description="A lecture outline, key takeaways, and reviewable high-yield study suggestions."
        actions={<Button as={Link} to={`/review?sourceId=${encodeURIComponent(source.id)}&status=all`} variant="secondary">Manage cards</Button>}
      />
      <ErrorMessage onRetry={load}>{error}</ErrorMessage>
      {notice && <div className="notice notice--success" role="status">{notice}</div>}
      {!guide ? (
        <Surface>
          <EmptyState
            icon={BookOpen}
            title="No study guide yet"
            detail="Create an outline and source-linked high-yield suggestions from this saved lecture."
            action={<Button onClick={analyzeSource} loading={busy}><Sparkles size={16} /> Analyze lecture</Button>}
          />
        </Surface>
      ) : (
        <>
          <div className="study-guide-summary">
            <span>{sections.length} sections</span>
            <span>{selectedHighlights.length} active high-yield marks</span>
            <span>{sections.reduce((count, section) => count + section.takeaways.length, 0)} takeaways</span>
          </div>
          <div className="study-guide-layout">
            <Surface className="study-guide-outline">
              <h2>Lecture outline</h2>
              <ol>
                {sections.map((section) => (
                  <li key={section.id}>
                    <button
                      type="button"
                      className={section.id === activeSection?.id ? "is-active" : ""}
                      aria-current={section.id === activeSection?.id ? "location" : undefined}
                      onClick={() => setActiveSectionId(section.id)}
                    >
                      <strong>{section.title}</strong>
                      <span>{section.takeaways.length} takeaways</span>
                    </button>
                  </li>
                ))}
              </ol>
            </Surface>
            <div className="study-guide-content">
              {activeSection && (
                <Surface>
                  <div className="section-heading study-guide-section-heading">
                    <div><h2>{activeSection.title}</h2><p>{activeSection.summary}</p></div>
                    {activeSection.sourceReference && <span className="study-source-ref">{activeSection.sourceReference}</span>}
                  </div>
                  {activeHighlights.length > 0 && (
                    <div className="study-highlights">
                      {activeHighlights.map((highlight) => (
                        <article className={`study-highlight${highlight.enabled ? "" : " is-removed"}`} key={highlight.id}>
                          <div className="study-highlight-heading">
                            <strong>{highlight.enabled ? "HIGH YIELD" : "REMOVED"}</strong>
                            <Button
                              variant="ghost"
                              size="small"
                              disabled={busy}
                              onClick={() => void updateHighlight(highlight, !highlight.enabled)}
                            >
                              {highlight.enabled ? <><Check size={14} /> Keep</> : <><RotateCcw size={14} /> Restore</>}
                            </Button>
                          </div>
                          <p className="study-highlight-text">{highlight.text}</p>
                          <p className="study-highlight-reason"><b>Why marked:</b> {highlight.rationale}</p>
                          <details className="source-quote">
                            <summary>Source {highlight.sourceReference ? `· ${highlight.sourceReference}` : "quote"}</summary>
                            <p>{highlight.sourceQuote}</p>
                          </details>
                        </article>
                      ))}
                    </div>
                  )}
                  <h3 className="study-takeaways-title">Key takeaways</h3>
                  <ul className="study-takeaways">
                    {activeSection.takeaways.map((takeaway) => <li key={takeaway}>{takeaway}</li>)}
                  </ul>
                  <details className="source-quote">
                    <summary>Section source {activeSection.sourceReference ? `· ${activeSection.sourceReference}` : "quote"}</summary>
                    <p>{activeSection.sourceQuote}</p>
                  </details>
                </Surface>
              )}
              <Surface className="study-guide-actions">
                <div className="section-heading"><div><h2>Study from this lecture</h2><p>Use your kept highlights or the full source as the input.</p></div></div>
                <div className="study-action-buttons">
                  <Button onClick={() => void makeCards(true)} loading={busy} disabled={highlightTextLength < 40}>Make cards from highlights</Button>
                  <Button variant="secondary" onClick={() => void makeCards(false)} loading={busy}>Make cards from full lecture</Button>
                  <Button variant="secondary" onClick={createQuiz} loading={busy} disabled={!selectedHighlights.length}>Practice quiz</Button>
                </div>
                <p className="field-hint">AI high-yield marks are study suggestions, not a guarantee of exam coverage or clinical guidance. Verify against the cited lecture.</p>
              </Surface>
              {quiz && (
                <Surface className="study-quiz-panel">
                  <div className="section-heading"><div><h2>Practice quiz</h2><p>Your answers and score are not saved.</p></div></div>
                  <form onSubmit={submitQuiz}>
                    {quiz.map((question, questionIndex) => (
                      <fieldset className="study-quiz-question" key={`${questionIndex}-${question.question}`}>
                        <legend>{questionIndex + 1}. {question.question}</legend>
                        {question.choices.map((choice, choiceIndex) => (
                          <label className="study-quiz-choice" key={`${questionIndex}-${choiceIndex}`}>
                            <input
                              type="radio"
                              name={`question-${questionIndex}`}
                              value={choiceIndex}
                              checked={answers[questionIndex] === choiceIndex}
                              disabled={quizSubmitted}
                              onChange={() => setAnswers({ ...answers, [questionIndex]: choiceIndex })}
                            />
                            <span>{choice}</span>
                          </label>
                        ))}
                        {quizSubmitted && (
                          <div className={`study-quiz-feedback${answers[questionIndex] === question.answerIndex ? " is-correct" : " is-incorrect"}`}>
                            <strong>{answers[questionIndex] === question.answerIndex ? "Correct" : "Review this answer"}</strong>
                            <p>{question.explanation}</p>
                            <small>{question.sourceReference ? `${question.sourceReference} · ` : ""}{question.sourceQuote}</small>
                          </div>
                        )}
                      </fieldset>
                    ))}
                    {!quizSubmitted ? (
                      <Button type="submit" disabled={Object.keys(answers).length !== quiz.length}>Check answers</Button>
                    ) : (
                      <p className="study-quiz-score" role="status">Score: {answeredCorrectly} / {quiz.length} · This result is not saved.</p>
                    )}
                  </form>
                </Surface>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}
