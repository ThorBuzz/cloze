import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  FileText,
  Image,
  LoaderCircle,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { api } from "@/components/api";
import { Button, ErrorMessage, Field, LoadingState, PageHeader, Surface, TextAreaField } from "@/components/ui";
import { EXTRACT_LIMITS } from "@/lib/extract/config";
import { makeImageBatches, prepareFile } from "@/lib/extract/client";
import { scrubSourceIdentifiers } from "@/lib/extract/privacy";

const STEPS = [
  { id: "source", label: "Add source" },
  { id: "options", label: "Set up" },
  { id: "complete", label: "Ready" },
];

export function CreatePage() {
  const fileInput = useRef(null);
  const [step, setStep] = useState("source");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [files, setFiles] = useState([]);
  const [pageRange, setPageRange] = useState("");
  const [includeSlideImages, setIncludeSlideImages] = useState(false);
  const [imageConsent, setImageConsent] = useState(false);
  const [decks, setDecks] = useState([]);
  const [settings, setSettings] = useState(null);
  const [deckId, setDeckId] = useState("");
  const [model, setModel] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const navigate = useNavigate();

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [nextDecks, nextSettings] = await Promise.all([
        api("/api/decks"),
        api("/api/settings"),
      ]);
      setDecks(nextDecks);
      setSettings(nextSettings);
      setDeckId(nextDecks.find((deck) => deck.isInbox)?.id || nextDecks[0]?.id || "");
      setModel(nextSettings?.model || "gemini-3.5-flash-lite");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not prepare your study workspace.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const wordCount = useMemo(() => text.trim() ? text.trim().split(/\s+/).length : 0, [text]);
  const overLimit = text.length > 30000;
  const imageExtractionPossible = files.some((file) =>
    /\.(pdf|jpe?g|png|webp|heic|heif)$/i.test(file.name)
      || (includeSlideImages && /\.pptx$/i.test(file.name)),
  );
  const stepIndex = STEPS.findIndex((item) => item.id === step);
  const selectedDeck = decks.find((deck) => deck.id === deckId);
  const selectedDeckId = selectedDeck?.id || "inbox";

  function assignFiles(selected) {
    setError("");
    setImageConsent(false);
    if (selected.length > EXTRACT_LIMITS.maxFilesPerRun) {
      setError(`Choose no more than ${EXTRACT_LIMITS.maxFilesPerRun} files at a time.`);
      if (fileInput.current) fileInput.current.value = "";
      return;
    }
    const tooLarge = selected.find((file) => file.size > EXTRACT_LIMITS.maxFileBytes);
    if (tooLarge) {
      setError(`${tooLarge.name} is larger than 25 MB.`);
      if (fileInput.current) fileInput.current.value = "";
      return;
    }
    setFiles(selected);
  }

  function chooseFiles(event) {
    assignFiles([...(event.target.files ?? [])]);
    event.target.value = "";
  }

  async function extractImages(images) {
    if (images.length > EXTRACT_LIMITS.maxImagesPerSession) {
      throw new Error(`Include no more than ${EXTRACT_LIMITS.maxImagesPerSession} scanned pages or images in one run.`);
    }
    const extracted = new Map();
    const batches = makeImageBatches(images);
    for (const [batchIndex, batch] of batches.entries()) {
      setProgress(`Reading images · batch ${batchIndex + 1} of ${batches.length}`);
      const form = new FormData();
      const metadata = batch.map((image, index) => {
        const field = `image-${index}`;
        form.append(field, image.blob, `${field}.jpg`);
        return { field, marker: image.marker };
      });
      form.append("metadata", JSON.stringify({ images: metadata }));
      const response = await api("/api/extract", { method: "POST", body: form });
      for (const item of response.results) extracted.set(item.marker, item.text);
    }
    return extracted;
  }

  async function readFiles() {
    if (!files.length) return text.trim();
    const sections = [];
    let totalImages = 0;
    for (const [index, file] of files.entries()) {
      setProgress(`Preparing ${file.name} · ${index + 1} of ${files.length}`);
      const prepared = await prepareFile(file, { pageRange, includeSlideImages });
      totalImages += prepared.images.length;
      if (totalImages > EXTRACT_LIMITS.maxImagesPerSession) {
        throw new Error(`Choose files with no more than ${EXTRACT_LIMITS.maxImagesPerSession} scanned pages or images total.`);
      }
      const extracted = await extractImages(prepared.images);
      const content = prepared.segments
        .map((segment) => segment.text || extracted.get(segment.marker) || "")
        .filter(Boolean)
        .join("\n\n");
      sections.push(`## ${file.name}\n\n${content}`);
    }
    return [text.trim(), ...sections].filter(Boolean).join("\n\n").trim();
  }

  async function continueToOptions() {
    setError("");
    setBusy(true);
    try {
      const extractedText = await readFiles();
      const cleanText = scrubSourceIdentifiers(extractedText);
      if (cleanText.length < 40) throw new Error("Add at least a few sentences of source material before continuing.");
      if (cleanText.length > 30000) throw new Error("This source is longer than 30,000 characters. Select fewer pages or trim the text.");
      setText(cleanText);
      setStep("options");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not read the selected material.");
    } finally {
      setBusy(false);
      setProgress("");
    }
  }

  async function generateCards() {
    setError("");
    setBusy(true);
    setProgress("Creating source-grounded study cards");
    try {
      const response = await api("/api/generate", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim() || files[0]?.name.replace(/\.[^.]+$/, "") || "Study notes",
          text: scrubSourceIdentifiers(text),
          deckId: deckId || undefined,
          model: model || undefined,
          provider: settings?.provider || undefined,
        }),
      });
      setResult(response);
      try {
        localStorage.setItem("clozeforge-last-prompt", JSON.stringify({
          systemPrompt: response.systemPrompt || "",
          injectedExamples: response.injectedExamples || [],
          createdAt: new Date().toISOString(),
        }));
      } catch (cause) {
        console.warn("The prompt inspector could not be updated.", cause);
      }
      setStep("complete");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Card generation failed.");
    } finally {
      setBusy(false);
      setProgress("");
    }
  }

  async function generateStudyGuide() {
    setError("");
    setBusy(true);
    setProgress("Organizing lecture sections and high-yield ideas");
    try {
      const response = await api("/api/study-guide", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim() || files[0]?.name.replace(/\.[^.]+$/, "") || "Study notes",
          text: scrubSourceIdentifiers(text),
          model: model || undefined,
          provider: settings?.provider || undefined,
        }),
      });
      navigate(`/study-guide/${encodeURIComponent(response.sourceId)}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The study guide could not be generated.");
    } finally {
      setBusy(false);
      setProgress("");
    }
  }

  async function dismissPrivacyReminder() {
    setError("");
    setBusy(true);
    try {
      const saved = await api("/api/settings", {
        method: "PUT",
        body: JSON.stringify({ ...settings, privacyBannerDismissed: true }),
      });
      setSettings(saved);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save your privacy preference.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingState label="Preparing your study workspace" />;

  return (
    <>
      <PageHeader
        title="Create a study session from your source."
        description="Add notes once, then make a study guide or focused cloze cards from the same material."
      />
      {error && <ErrorMessage onRetry={load}>{error}</ErrorMessage>}
      {settings && !settings.privacyBannerDismissed && (
        <div className="notice notice--privacy" role="note">
          <ShieldCheck size={17} />
          <span>Remove identifiers from images before upload. Scanned pages are sent to Gemini for transcription after you confirm below.</span>
          <Button variant="ghost" size="small" onClick={dismissPrivacyReminder} loading={busy}>Dismiss</Button>
        </div>
      )}
      <div className="creation-steps" aria-label="Creation progress">
        {STEPS.map((item, index) => (
          <div className={`creation-step${index === stepIndex ? " is-active" : index < stepIndex ? " is-complete" : ""}`} key={item.id}>
            {item.label}
          </div>
        ))}
      </div>

      {step === "source" && (
        <Surface className="creation-panel">
          <div className="section-heading">
            <div><h2>Start with your source</h2><p>Paste text or upload notes. Personal identifiers are removed before generation.</p></div>
          </div>
          <div className="create-input-grid">
            <TextAreaField
              label="Source material"
              placeholder="Paste lecture notes, textbook excerpts, or a clinical vignette…"
              value={text}
              onChange={(event) => setText(event.target.value)}
              rows={13}
              maxLength={32000}
              hint={`${text.length.toLocaleString()} / 30,000 characters · ${wordCount.toLocaleString()} words`}
            />
            <div className="upload-column">
              <button type="button" className="upload-zone" onClick={() => fileInput.current?.click()} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); assignFiles([...event.dataTransfer.files]); }}>
                <span className="upload-icon"><Upload size={19} /></span>
                <strong>Upload study material</strong>
                <span>PDF, DOCX, PPTX, TXT, Markdown, or images</span>
                <small>Maximum 25 MB per file</small>
              </button>
              <input ref={fileInput} className="visually-hidden" type="file" multiple accept=".pdf,.docx,.pptx,.txt,.md,.jpg,.jpeg,.png,.webp,.heic,.heif" onChange={chooseFiles} />
              {files.length > 0 && (
                <div className="selected-files">
                  {files.map((file) => <div className="selected-file" key={`${file.name}-${file.lastModified}`}><FileText size={15} /><span>{file.name}</span><small>{formatBytes(file.size)}</small></div>)}
                  <button type="button" className="text-button" onClick={() => setFiles([])}>Remove all</button>
                </div>
              )}
              {files.some((file) => /\.pdf$/i.test(file.name)) && (
                <Field label="PDF pages (optional)" placeholder="All pages, or e.g. 1-3, 5" value={pageRange} onChange={(event) => setPageRange(event.target.value)} />
              )}
              {files.some((file) => /\.pptx$/i.test(file.name)) && (
                <label className="check-option"><input type="checkbox" checked={includeSlideImages} onChange={(event) => { setIncludeSlideImages(event.target.checked); setImageConsent(false); }} /><span>Read embedded slide images too</span></label>
              )}
              <div className="privacy-note"><Image size={15} /><span>Text is scrubbed before generation. Scanned pages or selected images are sent to Gemini for transcription.</span></div>
              {imageExtractionPossible && (
                <label className="check-option check-option--consent">
                  <input type="checkbox" checked={imageConsent} onChange={(event) => setImageConsent(event.target.checked)} />
                  <span>I understand image content may be sent to Gemini. I have removed identifiers from these images.</span>
                </label>
              )}
            </div>
          </div>
          {overLimit && <p className="inline-error">Trim your source to 30,000 characters before continuing.</p>}
          {progress && <p className="progress-note"><LoaderCircle size={16} className="loading-spinner" />{progress}</p>}
          <div className="panel-footer">
            <span className="field-hint">Only use material you’re allowed to study from.</span>
            <Button onClick={continueToOptions} loading={busy} disabled={overLimit || (!text.trim() && !files.length) || (imageExtractionPossible && !imageConsent)}>Continue</Button>
          </div>
        </Surface>
      )}

      {step === "options" && (
        <Surface className="creation-panel">
          <div className="section-heading">
            <div><h2>Choose how you want to study</h2><p>Start with a source-grounded study guide, or make cloze cards directly.</p></div>
            <Button variant="ghost" onClick={() => setStep("source")}><ArrowLeft size={15} /> Edit source</Button>
          </div>
          <div className="generation-layout">
            <div className="form-stack">
              <Field label="Source title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder={files[0]?.name.replace(/\.[^.]+$/, "") || "Study notes"} maxLength={120} />
              <label className="field">
                <span className="field-label">Save cards to</span>
                <select className="input" value={deckId} onChange={(event) => setDeckId(event.target.value)}>
                  {decks.map((deck) => <option value={deck.id} key={deck.id}>{deck.name}</option>)}
                </select>
              </label>
              <label className="field">
                <span className="field-label">AI model</span>
                <select className="input" value={model} onChange={(event) => setModel(event.target.value)}>
                  <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash-Lite · Fast</option>
                  <option value="gemini-4-carbon">Gemini 4 Carbon · Detailed</option>
                  <option value="claude-haiku-5-5">Claude Haiku 5.5 · Fast</option>
                  <option value="claude-sonnet-5-5">Claude Sonnet 5.5 · Detailed</option>
                  <option value="claude-opus-5-5">Claude Opus 5.5 · Advanced</option>
                </select>
                <span className="field-hint">Your account’s configured provider must have a server API key.</span>
              </label>
              <p className="generation-tip">Study guides keep key points linked to your source. Cards are saved directly to this deck, and you can delete any you don't want.</p>
            </div>
            <div className="source-preview">
              <h3>{title || files[0]?.name.replace(/\.[^.]+$/, "") || "Study notes"}</h3>
              <p>{text.slice(0, 620)}{text.length > 620 ? "…" : ""}</p>
              <span className="preview-count">{wordCount.toLocaleString()} words</span>
            </div>
          </div>
          {progress && <p className="progress-note"><LoaderCircle size={16} className="loading-spinner" />{progress}</p>}
          <div className="panel-footer">
            <button type="button" className="text-button" onClick={() => setStep("source")}><ArrowLeft size={15} /> Back to source</button>
            <div className="create-output-actions">
              <Button onClick={generateStudyGuide} loading={busy}>Create study guide</Button>
              <Button variant="secondary" onClick={generateCards} loading={busy}>Generate study cards</Button>
            </div>
          </div>
        </Surface>
      )}

      {step === "complete" && (
        <Surface className="complete-panel">
          <h2>{result?.cards?.length ?? 0} {result?.cards?.length === 1 ? "card" : "cards"} saved to {selectedDeck?.name || "your deck"}.</h2>
          <p>Your cards are ready to use. Edit or delete anything you don't want.</p>
          {result?.rejectedCards?.length > 0 && (
            <p className="notice" role="status">
              {result.rejectedCards.length} generated {result.rejectedCards.length === 1 ? "card was" : "cards were"} skipped because they did not pass source and format checks.
            </p>
          )}
          {result?.recap && (
            <section className="generation-recap" aria-label="Generation recap">
              <h3>{result.recap.title}</h3>
              <p>{result.recap.coreTakeaway}</p>
              {result.recap.pearls.length > 0 && (
                <ul>{result.recap.pearls.map((pearl, index) => <li key={`${pearl.text}-${index}`}>{pearl.text}</li>)}</ul>
              )}
            </section>
          )}
          {result?.recapWarnings?.length > 0 && (
            <p className="field-hint" role="status">{result.recapWarnings[0]}</p>
          )}
          <div className="complete-actions">
            <Button onClick={() => navigate(`/review?sourceId=${encodeURIComponent(result?.sourceId || "")}&status=all`)}>Manage saved cards</Button>
            <Button as={Link} to={`/decks/${encodeURIComponent(selectedDeckId)}`} variant="secondary">Open deck</Button>
            <Button variant="ghost" onClick={() => { setStep("source"); setText(""); setTitle(""); setFiles([]); setResult(null); }}>Create another set</Button>
          </div>
          <Link className="subtle-link" to="/train?tab=inspector">View the generation prompt</Link>
        </Surface>
      )}
    </>
  );
}

function formatBytes(bytes) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
