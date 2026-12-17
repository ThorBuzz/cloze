"use client";

import {
  Activity, AlertTriangle, ArrowDown, ArrowDownToLine, ArrowUp, BookOpen, Check, ChevronDown,
  ChevronLeft, ChevronRight, CircleHelp, ClipboardCheck, FileImage, FileText, FlaskConical,
  GraduationCap, Keyboard, Library, LoaderCircle, Menu, Moon, Plus, Search,
  Settings2, ShieldCheck, Sparkles, Sun, Trash2, Upload, X,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { lintCard, parseClozes, previewClozes } from "@/lib/cloze";
import { exportAnki } from "@/lib/export";
import type { Card, GoldExample, RuleSet, Source } from "@/lib/schemas";
import { Button } from "@/components/ui/button";
import { AccountMenu } from "@/components/account-menu";
import { authenticatedFetch } from "@/lib/auth-client";
import { DEFAULT_LLM_MODELS, LLM_MODELS, type LlmModelId, type LlmProviderId } from "@/lib/llm/provider";
import { firebaseAuth } from "@/lib/firebase-client";
import { EXTRACT_LIMITS } from "@/lib/extract/config";
import {
  makeImageBatches, prepareFile, readExtractCache, sha256File,
  writeExtractCache, type PreparedDocument,
} from "@/lib/extract/client";
import { scrubSourceIdentifiers } from "@/lib/extract/privacy";

type Screen = "workspace" | "examples" | "rules" | "export" | "settings" | "prompt";
type WorkspaceStep = "add" | "check" | "review" | "export";
type WorkspaceLayout = "focus" | "classic";
type InjectedExample = Pick<GoldExample, "id" | "inputSnippet" | "cardText" | "cardExtra" | "note">;
type UploadStatus = "queued" | "optimizing" | "extracting" | "done" | "error";
type UploadEntry = {
  id: string;
  file: File;
  status: UploadStatus;
  progress: number;
  optimizedSize?: number;
  pageRange: string;
  includeSlideImages: boolean;
  forceReextract: boolean;
  hash?: string;
  prepared?: PreparedDocument;
  extractedText?: string;
  error?: string;
};

const sourceId = "sample-ghana-study-note";
const studyText = `Approach to severe falciparum malaria

Severe Plasmodium falciparum malaria is a medical emergency. Infected erythrocytes express PfEMP1 on their surface. PfEMP1 binds endothelial ICAM-1 and CD36, promoting cytoadherence and sequestration in the microvasculature. This process contributes to impaired tissue perfusion and organ dysfunction.

Clinical assessment should identify altered consciousness, respiratory distress, shock, hypoglycaemia, severe anaemia, renal impairment and acidosis. In a febrile patient, a thick blood film is sensitive for detecting parasites while a thin film supports species identification and parasite quantification.

Acute pancreatitis commonly causes persistent epigastric pain radiating to the back, with nausea and vomiting. A serum lipase greater than three times the upper limit of normal supports the diagnosis. Gallstones and alcohol are important causes. Initial care includes assessment of severity, fluid status, analgesia and the underlying cause.

For treatment choices, dosing and schedules, consult the current Ghana Standard Treatment Guidelines. Recommendations can change and should be checked against the current national protocol.`;

const initialCards: Card[] = ([
  {
    id: "sample-malaria-p1", sourceId, paper: "P1", discipline: "BasicScience",
    text: "In severe Plasmodium falciparum malaria, infected erythrocytes express {{c1::PfEMP1}} that binds endothelial ICAM-1 and CD36, promoting sequestration.",
    extra: "- PfEMP1 mediates cytoadherence of infected erythrocytes.\n- Sequestration impairs tissue perfusion and can cause organ dysfunction.",
    tags: ["malaria", "pathophysiology", "P1"],
    sourceQuote: "Infected erythrocytes express PfEMP1 on their surface. PfEMP1 binds endothelial ICAM-1 and CD36, promoting cytoadherence and sequestration in the microvasculature.",
    needsVerification: false, verificationReason: null, status: "draft", lintFlags: [], createdAt: new Date().toISOString(),
  },
  {
    id: "sample-malaria-p2", sourceId, paper: "P2", discipline: "Medicine",
    text: "In a febrile patient, a thick blood film is sensitive for detecting {{c1::parasites}}, while a thin film supports species identification and quantification.",
    extra: "- Thick films concentrate blood and improve detection.\n- Thin films preserve morphology for species identification.",
    tags: ["malaria", "diagnosis", "P2"],
    sourceQuote: "In a febrile patient, a thick blood film is sensitive for detecting parasites while a thin film supports species identification and parasite quantification.",
    needsVerification: false, verificationReason: null, status: "draft", lintFlags: [], createdAt: new Date().toISOString(),
  },
  {
    id: "sample-pancreatitis", sourceId, paper: "P2", discipline: "Medicine",
    text: "Acute pancreatitis commonly causes persistent epigastric pain radiating to the {{c1::back}}, with nausea and vomiting.",
    extra: "- This pain pattern is characteristic but not diagnostic alone.\n- Interpret it with enzyme findings and clinical context.",
    tags: ["pancreatitis", "diagnosis", "P2"],
    sourceQuote: "Acute pancreatitis commonly causes persistent epigastric pain radiating to the back, with nausea and vomiting.",
    needsVerification: false, verificationReason: null, status: "draft", lintFlags: [], createdAt: new Date().toISOString(),
  },
  {
    id: "sample-lipase", sourceId, paper: "P1", discipline: "BasicScience",
    text: "In a patient with characteristic pain, serum lipase greater than three times the upper limit of normal supports {{c1::acute pancreatitis}}.",
    extra: "- Lipase is a pancreatic enzyme used in the diagnostic criteria.\n- Interpret with the pain history and other clinical findings.",
    tags: ["pancreatitis", "biochemistry", "P1"],
    sourceQuote: "A serum lipase greater than three times the upper limit of normal supports the diagnosis.",
    needsVerification: false, verificationReason: null, status: "draft", lintFlags: [], createdAt: new Date().toISOString(),
  },
  {
    id: "sample-verify", sourceId, paper: "P2", discipline: "Medicine",
    text: "For treatment choices and dosing, check the current {{c1::Ghana Standard Treatment Guidelines}} before prescribing.",
    extra: "- National recommendations can change over time.\n- Verify the current Ghana STG before applying a regimen.",
    tags: ["Ghana", "safe-prescribing", "verify"], sourceQuote: "For treatment choices, dosing and schedules, consult the current Ghana Standard Treatment Guidelines.",
    needsVerification: true, verificationReason: "check against current Ghana STG", status: "draft", lintFlags: [], createdAt: new Date().toISOString(),
  },
] satisfies Card[]).map((card, _, all) => ({ ...card, lintFlags: lintCard(card, all.filter((other) => other.id !== card.id)) }));

const navigation: Array<{ id: Screen; name: string; icon: typeof FileText }> = [
  { id: "workspace", name: "Workspace", icon: FileText },
  { id: "examples", name: "Gold examples", icon: Library },
  { id: "rules", name: "Generation rules", icon: BookOpen },
  { id: "export", name: "Export", icon: ArrowDownToLine },
  { id: "settings", name: "Settings", icon: Settings2 },
];

const defaultRules = `- Vignette-style thinking: facts live in clinical context. Keep the clinical trigger/pivot (timeline, lab threshold, drug exposure, exam finding, demographic) VISIBLE outside the cloze.
- Multi-step chains: where relevant, split into sequential clozes (diagnosis -> mechanism -> enzyme/substrate -> next step) using c1, c2, c3.
- Strict atomicity: each {{cN::...}} hides ONE testable unit, ideally <= 5-6 words. Never hide whole sentences.
- Test mechanisms and next-best steps, not only disease names. Include directional arrows (↑/↓) as clozes where they are the point.
- Pharmacology: never cloze a drug name in isolation. Bind it to indication, mechanism, key adverse effect, or contraindication.
- Differentials: isolate the single distinguishing feature between look-alike conditions; produce paired cards.
- Anti-buzzword: prefer descriptive findings over classic buzzwords where it adds reasoning value.
- For each disease/topic where the source supports it, produce a Paper 1 angle (mechanism/basic/para-clinical) AND a Paper 2 angle (diagnosis/management/prevention).
- Ghana/tropical context: prioritize local epidemiology, national protocols, community health/prevention, district-level decisions.
- The extra field: 2-3 bullets covering why the answer fits, the main distractor/differential and how it would differ, and the underlying mechanism.
- Only use facts supported by the source text. Put the supporting passage in sourceQuote. If a card relies on a Ghana-specific or guideline-specific claim (dosing, first-line choice, schedules), set needsVerification=true with a reason ("check against current Ghana STG"). Never invent guideline details. Never merge conflicting regimens into one answer.
- Do not output patient names or identifiers.`;

function words(value: string) { return value.trim() ? value.trim().split(/\s+/).length : 0; }
function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
function chunksByHeading(value: string) {
  const sections = value.split(/(?=^#{1,3}\s|^[^\n]{3,80}\n[-=]{3,}\s*$)/m).filter((part) => part.trim());
  const chunks: string[] = [];
  let current = "";
  for (const section of sections.length ? sections : [value]) {
    if (words(`${current} ${section}`) > 1400 && current) { chunks.push(current.trim()); current = section; }
    else current += `\n${section}`;
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

function renderClozePreview(text: string, side: "front" | "back", active = 1) {
  const preview = previewClozes(text, side, active);
  if (side === "back") return preview;
  return preview.split(/(\[[^\]]*\])/g).map((part, index) => part.startsWith("[") && part.endsWith("]")
    ? <span className="cloze-blank" aria-label="Hidden answer" key={index}>{part.slice(1, -1) || "\u00a0"}</span>
    : part);
}

function EmptyIllustration({ kind }: { kind: "source" | "cards" | "reviewed" }) {
  if (kind === "source") return <svg className="empty-illustration" viewBox="0 0 96 72" aria-hidden="true"><path d="M12 17c13-6 25-3 36 4v39c-11-7-23-10-36-4zM84 17c-13-6-25-3-36 4v39c11-7 23-10 36-4z" fill="none" stroke="currentColor" strokeWidth="2"/><path d="M23 27c7-2 13-1 18 2M23 36c7-2 13-1 18 2M73 27c-7-2-13-1-18 2M73 36c-7-2-13-1-18 2" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="2"/><path d="M39 52h18" stroke="var(--gold)" strokeLinecap="round" strokeWidth="3"/></svg>;
  if (kind === "cards") return <svg className="empty-illustration" viewBox="0 0 96 72" aria-hidden="true"><rect x="17" y="12" width="48" height="42" rx="5" fill="none" stroke="currentColor" strokeWidth="2"/><path d="M27 24h26M27 33h14M27 43h19" stroke="currentColor" strokeLinecap="round" strokeWidth="2"/><path d="M61 27h18v34H34v-7" fill="var(--surface)" stroke="currentColor" strokeLinejoin="round" strokeWidth="2"/><path d="M50 46h16" stroke="var(--gold)" strokeLinecap="round" strokeWidth="3"/></svg>;
  return <svg className="empty-illustration" viewBox="0 0 96 72" aria-hidden="true"><circle cx="48" cy="36" r="25" fill="none" stroke="currentColor" strokeWidth="2"/><path d="m36 36 8 8 17-18" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3"/><path d="M37 56h22" stroke="var(--gold)" strokeLinecap="round" strokeWidth="3"/></svg>;
}

function markedSource(text: string, quote: string) {
  const ranges = [
    ...[...text.matchAll(/\b(?:Mr|Mrs|Ms|Dr)\.?\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?\b|\b(?:Patient|Name)\s*[:#-]?\s*[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?|\b(?:MRN|UHID|Hospital\s*(?:No|Number|ID))\s*[:#-]?\s*[A-Z0-9-]+|\b[A-Z]{2,}\d{4,}\b|\b\d{8,}\b/g)].map((match) => ({ start: match.index ?? 0, end: (match.index ?? 0) + match[0].length, type: "privacy" })),
    ...[...text.matchAll(/\[illegible\]|\[\?\]/gi)].map((match) => ({ start: match.index ?? 0, end: (match.index ?? 0) + match[0].length, type: "uncertain" })),
  ];
  const quoteStart = quote ? text.indexOf(quote) : -1;
  if (quoteStart >= 0) ranges.push({ start: quoteStart, end: quoteStart + quote.length, type: "quote" });
  ranges.sort((a, b) => a.start - b.start);
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  for (const [index, range] of ranges.entries()) {
    if (range.start < cursor) continue;
    parts.push(text.slice(cursor, range.start));
    parts.push(<mark key={index} className={`${range.type}-mark`}>{text.slice(range.start, range.end)}</mark>);
    cursor = range.end;
  }
  parts.push(text.slice(cursor));
  return parts;
}

export default function ClozeForge() {
  const [screen, setScreen] = useState<Screen>("workspace");
  const [workspaceStep, setWorkspaceStep] = useState<WorkspaceStep>("add");
  const [workspaceLayout, setWorkspaceLayout] = useState<WorkspaceLayout>("focus");
  const [stepInitialized, setStepInitialized] = useState(false);
  const [showSourceQuote, setShowSourceQuote] = useState(false);
  const [showAllCards, setShowAllCards] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [showCardBack, setShowCardBack] = useState(false);
  const [reviewEditing, setReviewEditing] = useState(false);
  const [generationFailed, setGenerationFailed] = useState(false);
  const [clozeIndex, setClozeIndex] = useState(1);
  const [sourceText, setSourceText] = useState(studyText);
  const [sourceTitle, setSourceTitle] = useState("Approach to severe falciparum malaria");
  const [source, setSource] = useState<Source>({ id: sourceId, title: "Approach to severe falciparum malaria", rawText: studyText, createdAt: new Date().toISOString() });
  const [cards, setCards] = useState<Card[]>(initialCards);
  const [selectedId, setSelectedId] = useState(initialCards[0].id);
  const [filter, setFilter] = useState("all");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [chunking, setChunking] = useState(false);
  const [privacyBanner, setPrivacyBanner] = useState(true);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [dark, setDark] = useState(false);
  const [provider, setProvider] = useState<LlmProviderId>("gemini");
  const [model, setModel] = useState<LlmModelId>(DEFAULT_LLM_MODELS.gemini);
  const [deck, setDeck] = useState("MDCG Stage 1::ClozeForge");
  const [examples, setExamples] = useState<GoldExample[]>([]);
  const [search, setSearch] = useState("");
  const [editGold, setEditGold] = useState<string | null>(null);
  const [rules, setRules] = useState(defaultRules);
  const [activeRules, setActiveRules] = useState<RuleSet | null>(null);
  const [prompt, setPrompt] = useState("");
  const [injected, setInjected] = useState<InjectedExample[]>([]);
  const [exportIds, setExportIds] = useState<string[]>([]);
  const [paneSizes, setPaneSizes] = useState([28, 38, 34]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const [workspaceLoaded, setWorkspaceLoaded] = useState(false);
  const [onboardingComplete, setOnboardingComplete] = useState(false);
  const [uploadQueue, setUploadQueue] = useState<UploadEntry[]>([]);
  const [extracting, setExtracting] = useState(false);
  const [aiExtractionCount, setAiExtractionCount] = useState(0);
  const [extractionEstimate, setExtractionEstimate] = useState("");
  const [draggingFiles, setDraggingFiles] = useState(false);
  const systemReducedMotion = useReducedMotion();
  const sourceRef = useRef<HTMLTextAreaElement>(null);
  const cardRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const hasPendingUploads = uploadQueue.some((item) => item.status !== "done");

  const selected = cards.find((card) => card.id === selectedId) ?? cards[0];
  const shownCards = cards.filter((card) => filter === "all" || card.status === filter);
  const accepted = cards.filter((card) => card.status === "accepted");
  const sourceWordCount = words(sourceText);
  const chunks = sourceWordCount > 1500 ? chunksByHeading(sourceText) : [sourceText];
  const pickedExport = accepted.filter((card) => exportIds.includes(card.id));
  const transitionDuration = reduceMotion || systemReducedMotion ? 0 : 0.16;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedStep = params.get("step");
    const validSteps: WorkspaceStep[] = ["add", "check", "review", "export"];
    const rememberedStep = localStorage.getItem(`clozeforge-step:${params.get("source") ?? sourceId}`);
    const initialStep = validSteps.includes(requestedStep as WorkspaceStep)
      ? requestedStep as WorkspaceStep
      : validSteps.includes(rememberedStep as WorkspaceStep) ? rememberedStep as WorkspaceStep : "add";
    const savedLayout = localStorage.getItem("clozeforge-layout");
    const preferenceFrame = window.requestAnimationFrame(() => {
      setWorkspaceStep(initialStep);
      setStepInitialized(true);
      if (savedLayout === "classic" || savedLayout === "focus") setWorkspaceLayout(savedLayout);
      const saved = localStorage.getItem("clozeforge-settings");
      if (saved) try {
        const settings = JSON.parse(saved) as { dark?: boolean };
        if (typeof settings.dark === "boolean") setDark(settings.dark);
      } catch { /* Keep local defaults. */ }
    });
    authenticatedFetch("/api/settings").then(async (response) => {
      if (!response.ok) return;
      const settings = await response.json() as { deckName: string; model: string; provider?: LlmProviderId; privacyBannerDismissed: boolean; reduceAnimations: boolean; onboardingComplete: boolean };
      setDeck(settings.deckName);
      const nextProvider = settings.provider ?? "gemini";
      setProvider(nextProvider);
      if (LLM_MODELS.some((candidate) => candidate.id === settings.model && candidate.provider === nextProvider)) setModel(settings.model as LlmModelId);
      setPrivacyBanner(!settings.privacyBannerDismissed);
      setReduceMotion(settings.reduceAnimations);
      setOnboardingComplete(settings.onboardingComplete);
    }).catch(() => undefined).finally(() => setPreferencesLoaded(true));
    authenticatedFetch("/api/workspace").then(async (response) => {
      if (!response.ok) return;
      const data = await response.json() as { sources?: Source[]; cards?: Card[]; goldExamples?: GoldExample[]; ruleSets?: RuleSet[] };
      setExamples(data.goldExamples ?? []);
      let workspaceSourceId = sourceId;
      if (Array.isArray(data.sources) && data.sources.length) {
        const latestSource = data.sources.at(-1)!;
        workspaceSourceId = latestSource.id;
        setSource(latestSource);
        setSourceTitle(latestSource.title);
        setSourceText(latestSource.rawText);
      } else if (Array.isArray(data.sources)) {
        const newSourceId = crypto.randomUUID();
        workspaceSourceId = newSourceId;
        setSource({ id: newSourceId, title: "", rawText: "", createdAt: new Date().toISOString() });
        setSourceTitle("");
        setSourceText("");
      }
      if (Array.isArray(data.cards)) {
        setCards(data.cards);
        const rememberedCard = localStorage.getItem(`clozeforge-card:${workspaceSourceId}`);
        setSelectedId(data.cards.find((card) => card.id === rememberedCard)?.id ?? data.cards[0]?.id ?? "");
      }
      const active = data.ruleSets?.find((item) => item.isActive);
      if (active) { setActiveRules(active); setRules(active.content); }
    }).catch(() => undefined).finally(() => setWorkspaceLoaded(true));
    return () => window.cancelAnimationFrame(preferenceFrame);
  }, []);

  useEffect(() => {
    if (!stepInitialized) return;
    const params = new URLSearchParams(window.location.search);
    params.set("source", source.id);
    params.set("step", workspaceStep);
    window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
    localStorage.setItem(`clozeforge-step:${source.id}`, workspaceStep);
  }, [source.id, stepInitialized, workspaceStep]);

  useEffect(() => {
    if (selectedId) localStorage.setItem(`clozeforge-card:${source.id}`, selectedId);
  }, [selectedId, source.id]);

  useEffect(() => {
    const restoreStep = () => {
      const step = new URLSearchParams(window.location.search).get("step");
      if (step === "add" || step === "check" || step === "review" || step === "export") setWorkspaceStep(step);
    };
    window.addEventListener("popstate", restoreStep);
    return () => window.removeEventListener("popstate", restoreStep);
  }, []);

  useEffect(() => {
    if (!preferencesLoaded) return;
    localStorage.setItem("clozeforge-settings", JSON.stringify({ dark }));
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.documentElement.dataset.reduceMotion = reduceMotion ? "true" : "false";
    const timer = window.setTimeout(() => {
      void authenticatedFetch("/api/settings", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ deckName: deck, model, provider, privacyBannerDismissed: !privacyBanner, reduceAnimations: reduceMotion, onboardingComplete }),
      }).catch(() => undefined);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [deck, model, provider, privacyBanner, reduceMotion, dark, onboardingComplete, preferencesLoaded]);

  useEffect(() => {
    if (!workspaceLoaded || !cards.length) return;
    const timer = window.setTimeout(() => {
      const serialCards = cards.map((card) => ({ ...card, tags: JSON.stringify(card.tags), lintFlags: JSON.stringify(card.lintFlags) }));
      void authenticatedFetch("/api/workspace", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ sources: [source], cards: serialCards }) }).catch(() => undefined);
    }, 500);
    return () => clearTimeout(timer);
  }, [cards, source, workspaceLoaded]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.matches("input,textarea,select,[contenteditable=true]")) {
        if ((event.metaKey || event.ctrlKey) && event.key === "Enter") { event.preventDefault(); void regenerate(); }
        return;
      }
      if (event.key.toLowerCase() === "a") setStatus("accepted");
      else if (event.key.toLowerCase() === "r") setStatus("rejected");
      else if (event.key.toLowerCase() === "e" && workspaceLayout === "focus" && workspaceStep === "review") { setReviewEditing(true); setTimeout(() => cardRef.current?.focus(), 0); }
      else if (event.key.toLowerCase() === "e") cardRef.current?.focus();
      else if (event.key.toLowerCase() === "s") void saveExample();
      else if (event.key.toLowerCase() === "j") moveCard(1);
      else if (event.key.toLowerCase() === "k") moveCard(-1);
      else if (workspaceLayout === "focus" && workspaceStep === "review" && event.key === "ArrowRight") moveCard(1);
      else if (workspaceLayout === "focus" && workspaceStep === "review" && event.key === "ArrowLeft") moveCard(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    if (overlayRef.current && sourceRef.current) overlayRef.current.scrollTop = sourceRef.current.scrollTop;
  }, [sourceText, selectedId]);

  function setStatus(status: Card["status"]) {
    if (!selected) return;
    setCards((current) => current.map((card) => card.id === selected.id ? { ...card, status } : card));
    setFilter("draft");
    const nextDraft = cards.find((card) => card.id !== selected.id && card.status === "draft");
    if (nextDraft) setSelectedId(nextDraft.id);
    setMessage(status === "accepted" ? "Card accepted." : "Card rejected.");
  }

  function navigateStep(step: WorkspaceStep) {
    setWorkspaceStep(step);
    const params = new URLSearchParams(window.location.search);
    params.set("source", source.id);
    params.set("step", step);
    window.history.pushState(null, "", `${window.location.pathname}?${params.toString()}`);
    localStorage.setItem(`clozeforge-step:${source.id}`, step);
    if (step === "review") {
      setFilter("all");
      setShowCardBack(false);
      setReviewEditing(false);
    }
    if (step === "export" && workspaceLayout === "focus") setExportIds(accepted.map((card) => card.id));
  }

  function moveCard(direction: number) {
    const index = shownCards.findIndex((card) => card.id === selectedId);
    const next = shownCards[(index + direction + shownCards.length) % shownCards.length];
    if (next) setSelectedId(next.id);
  }

  function updateCard(update: Partial<Card>) {
    if (!selected) return;
    setCards((current) => current.map((card) => {
      if (card.id !== selected.id) return card;
      const next = { ...card, ...update };
      return { ...next, lintFlags: lintCard(next, current.filter((entry) => entry.id !== card.id)) };
    }));
  }

  async function generate() {
    if (!sourceText.trim()) { setMessage("Add study material before generating."); sourceRef.current?.focus(); return; }
    if (sourceText.length > 30000) { setMessage("This source exceeds the 30,000-character limit. Split it into smaller sections before generating."); return; }
    if (sourceWordCount > 1500 && !chunking) { setMessage("Enable auto-chunking for sources over 1,500 words."); return; }
    setGenerationFailed(false);
    setBusy(true);
    const batches = sourceWordCount > 1500 ? chunks : [sourceText];
    setMessage(batches.length > 1 ? `Generating ${batches.length} chunks...` : "Generating source-backed cards...");
    try {
      const generated: Card[] = [];
      for (let index = 0; index < batches.length; index++) {
        const response = await authenticatedFetch("/api/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sourceId: `${source.id}-${index + 1}`, title: `${sourceTitle}${batches.length > 1 ? ` · Part ${index + 1}` : ""}`, text: batches[index], model, provider }) });
        const result = await response.json() as { cards?: Card[]; error?: string; systemPrompt?: string; injectedExamples?: InjectedExample[] };
        if (!response.ok) throw new Error(result.error ?? "Generation failed.");
        generated.push(...(result.cards ?? []).map((card) => ({ ...card, lintFlags: lintCard(card, generated) })));
        setPrompt(result.systemPrompt ?? "");
        setInjected(result.injectedExamples ?? []);
      }
      if (!generated.length) throw new Error("No cards were returned. Add more source detail and retry.");
      setCards(generated);
      setSelectedId(generated[0].id);
      setSource({ ...source, title: sourceTitle, rawText: sourceText });
      setMessage(`${generated.length} draft cards generated. Review each before export.`);
      if (workspaceLayout === "focus") navigateStep("review");
    } catch (error) { setGenerationFailed(true); setMessage(error instanceof Error ? error.message : "Generation failed. Please retry."); }
    finally { setBusy(false); }
  }

  async function regenerate() {
    if (!selected) return;
    setBusy(true);
    try {
      const response = await authenticatedFetch("/api/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sourceId: source.id, title: sourceTitle, text: `${selected.sourceQuote}\n\nFull context:\n${sourceText}`, model, provider }) });
      const result = await response.json() as { cards?: Card[]; error?: string; systemPrompt?: string; injectedExamples?: InjectedExample[] };
      if (!response.ok) throw new Error(result.error ?? "Regeneration failed.");
      if (!result.cards?.[0]) throw new Error("No replacement card was returned.");
      const replacement = { ...result.cards[0], id: selected.id, status: "draft" as const, lintFlags: [] };
      setCards((current) => current.map((card) => card.id === selected.id ? replacement : card));
      setPrompt(result.systemPrompt ?? ""); setInjected(result.injectedExamples ?? []);
      setMessage("Card regenerated as a draft.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Regeneration failed."); }
    finally { setBusy(false); }
  }

  async function saveExample() {
    if (!selected) return;
    const response = await authenticatedFetch("/api/gold", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ inputSnippet: selected.sourceQuote, cardText: selected.text, cardExtra: selected.extra, note: selected.needsVerification ? selected.verificationReason : "Corrected review card" }) });
    const example = await response.json() as GoldExample & { error?: string };
    if (!response.ok) { setMessage(example.error ?? "Could not save this example."); return; }
    setExamples((current) => [example, ...current.filter((item) => item.id !== example.id)]);
    setMessage("Saved as a gold example for future generations.");
  }

  async function deleteExample(id: string) {
    await authenticatedFetch("/api/gold", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) });
    setExamples((current) => current.filter((item) => item.id !== id));
  }

  async function saveGoldEdit(example: GoldExample) {
    const response = await authenticatedFetch("/api/gold", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(example) });
    if (!response.ok) { setMessage("Could not save this example."); return; }
    const saved = await response.json() as GoldExample;
    setExamples((current) => current.map((item) => item.id === saved.id ? saved : item));
    setEditGold(null);
  }

  async function saveRules(reset = false) {
    const response = await authenticatedFetch("/api/rules", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(reset ? { reset: true } : { content: rules }) });
    if (!response.ok) { setMessage("Could not save rules."); return; }
    const data = await response.json() as RuleSet;
    setActiveRules(data); setRules(data.content); setMessage(reset ? "Default rules restored." : "Active rules saved.");
  }

  function addFiles(files: FileList | File[]) {
    const accepted: File[] = [];
    const rejected: string[] = [];
    for (const file of Array.from(files)) {
      const extension = file.name.split(".").pop()?.toLowerCase();
      if (extension === "ppt") { rejected.push(`${file.name}: legacy .ppt files are unsupported; save it as .pptx.`); continue; }
      if (!["txt", "md", "docx", "pdf", "pptx", "jpg", "jpeg", "png", "webp", "gif", "heic", "heif"].includes(extension ?? "")) {
        rejected.push(`${file.name}: unsupported file type.`);
        continue;
      }
      if (file.size > EXTRACT_LIMITS.maxFileBytes) { rejected.push(`${file.name}: files must be 25 MB or smaller.`); continue; }
      accepted.push(file);
    }
    const available = EXTRACT_LIMITS.maxFilesPerRun - uploadQueue.length;
    if (accepted.length > available) {
      rejected.push(`A maximum of ${EXTRACT_LIMITS.maxFilesPerRun} files can be queued per run.`);
      accepted.splice(Math.max(0, available));
    }
    if (accepted.length) {
      setUploadQueue((current) => [...current, ...accepted.map((file) => ({
        id: crypto.randomUUID(), file, status: "queued" as const, progress: 0,
        pageRange: "", includeSlideImages: false, forceReextract: false,
      }))]);
      setExtractionEstimate("");
    }
    if (rejected.length) setMessage(rejected.join(" "));
  }

  function moveUpload(index: number, direction: -1 | 1) {
    setUploadQueue((current) => {
      const destination = index + direction;
      if (destination < 0 || destination >= current.length) return current;
      const next = [...current];
      [next[index], next[destination]] = [next[destination], next[index]];
      return next;
    });
  }

  async function extractUploads() {
    const candidates = uploadQueue.filter((item) => item.status !== "done");
    if (!candidates.length) return;
    const userId = firebaseAuth.currentUser?.uid;
    if (!userId) { setMessage("Sign in again before extracting files."); return; }
    setExtracting(true);
    setBusy(true);
    setMessage("");
    setExtractionEstimate("");
    const preparedItems: Array<{ item: UploadEntry; prepared: PreparedDocument; hash: string }> = [];
    const documentText: Array<{ item: UploadEntry; text: string }> = [];
    const failedFileIds = new Set<string>();
    let cacheWriteFailed = false;
    try {
      for (const item of candidates) {
        let prepared = item.prepared;
        const hash = item.hash ?? await sha256File(item.file);
        const cachedText = !item.forceReextract ? readExtractCache(userId, hash) : null;
        if (cachedText !== null) {
          prepared = { segments: [{ marker: "", text: cachedText }], images: [], optimizedSize: new TextEncoder().encode(cachedText).length };
          documentText.push({ item, text: cachedText });
          setUploadQueue((current) => current.map((entry) => entry.id === item.id ? { ...entry, status: "queued", progress: 0, hash, prepared, optimizedSize: prepared!.optimizedSize, extractedText: cachedText, error: undefined } : entry));
          continue;
        }
        if (!prepared) {
          setUploadQueue((current) => current.map((entry) => entry.id === item.id ? { ...entry, status: "optimizing", progress: 8, error: undefined } : entry));
          prepared = await prepareFile(item.file, { pageRange: item.pageRange, includeSlideImages: item.includeSlideImages });
        }
        preparedItems.push({ item, prepared, hash });
        setUploadQueue((current) => current.map((entry) => entry.id === item.id ? { ...entry, status: "queued", progress: 0, hash, prepared, optimizedSize: prepared!.optimizedSize, error: undefined } : entry));
      }

      const imageTotal = preparedItems.reduce((sum, entry) => sum + entry.prepared.images.length, 0);
      if (aiExtractionCount + imageTotal > EXTRACT_LIMITS.maxImagesPerSession) {
        throw new Error(`This session is limited to ${EXTRACT_LIMITS.maxImagesPerSession} AI-extracted pages or images. Remove files or start a new session.`);
      }
      const scannedPages = preparedItems.reduce((sum, entry) => sum + (entry.prepared.pdfSummary?.scannedPages ?? 0), 0);
      const estimate = `${scannedPages} scanned PDF pages and ${imageTotal - scannedPages} other images will use AI extraction.`;
      setExtractionEstimate(estimate);
      await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
      if (imageTotal > EXTRACT_LIMITS.aiConfirmationThreshold) {
        if (!window.confirm(`${estimate}\nProceed with AI extraction?`)) return;
      }

      for (const { item, prepared, hash } of preparedItems) {
        const extracted = new Map<number, string>();
        let failedBatches = 0;
        const batches = makeImageBatches(prepared.images);
        if (batches.length) {
          setUploadQueue((current) => current.map((entry) => entry.id === item.id ? { ...entry, status: "extracting", progress: 10 } : entry));
        }
        let completedImages = 0;
        for (const batch of batches) {
          let results: Array<{ marker: string; text: string }> | null = null;
          let lastError = "This image batch could not be extracted.";
          for (let attempt = 0; attempt < 2 && !results; attempt++) {
            try {
              const form = new FormData();
              const metadata = await Promise.all(batch.map(async (image, index) => {
                const field = `image-${index}`;
                form.set(field, image.blob, `${field}.jpg`);
                return { field, marker: image.marker };
              }));
              form.set("metadata", JSON.stringify({ images: metadata }));
              const response = await authenticatedFetch("/api/extract", { method: "POST", body: form });
              const body = await response.json() as { results?: Array<{ marker: string; text: string }>; error?: string };
              if (!response.ok) throw new Error(body.error ?? "This image batch could not be extracted.");
              if (!Array.isArray(body.results) || body.results.length !== batch.length) throw new Error("The extraction response did not match its image batch.");
              results = body.results;
            } catch (error) {
              lastError = error instanceof Error ? error.message : lastError;
              if (attempt === 0) await new Promise((resolve) => window.setTimeout(resolve, 600));
            }
          }
          if (!results) {
            failedBatches++;
            failedFileIds.add(item.id);
            setMessage(lastError);
            continue;
          }
          for (const result of results) {
            const index = prepared.images.findIndex((image) => image.marker === result.marker);
            if (index >= 0) extracted.set(index, result.text);
          }
          completedImages += batch.length;
          setAiExtractionCount((count) => count + batch.length);
          setUploadQueue((current) => current.map((entry) => entry.id === item.id ? { ...entry, progress: Math.min(95, 10 + Math.round(85 * completedImages / prepared.images.length)) } : entry));
        }
        const rawText = prepared.segments.map((segment) => {
          const text = segment.imageIndex === undefined ? segment.text ?? "" : extracted.get(segment.imageIndex) ?? `[Extraction failed: ${segment.marker}]`;
          return `${segment.marker ? `${segment.marker}\n` : ""}${text}`.trim();
        }).filter(Boolean).join("\n\n");
        const text = scrubSourceIdentifiers(rawText);
        if (!failedBatches && !writeExtractCache(userId, hash, text)) cacheWriteFailed = true;
        documentText.push({ item, text });
        setUploadQueue((current) => current.map((entry) => entry.id === item.id ? {
          ...entry,
          status: failedBatches ? "error" : "done",
          progress: failedBatches ? Math.min(95, entry.progress) : 100,
          hash,
          prepared,
          extractedText: text,
          error: failedBatches ? `${failedBatches} image batch(es) failed. Retry extraction or remove this file.` : undefined,
        } : entry));
      }

      const ordered = candidates.flatMap((item) => {
        const result = documentText.find((entry) => entry.item.id === item.id);
        return result ? [result.text] : [];
      });
      for (const result of documentText) {
        setUploadQueue((current) => current.map((entry) => entry.id === result.item.id && !failedFileIds.has(entry.id)
          ? { ...entry, status: "done", progress: 100, extractedText: result.text, error: undefined }
          : entry));
      }
      if (ordered.length) {
        const output = ordered.length > 1 ? ordered.map((text, index) => `--- Document ${index + 1} ---\n${text}`).join("\n\n") : ordered[0];
        const title = candidates.length === 1 ? candidates[0].file.name.replace(/\.[^.]+$/, "") : `${ordered.length} extracted files`;
        setSourceTitle(title);
        setSourceText(output);
        setSource((old) => ({ ...old, title, rawText: output }));
      }
      setMessage(failedFileIds.size
        ? "Some batches failed. Successful extractions are available for review; resolve failed files before generating."
        : cacheWriteFailed
          ? `${ordered.length} file(s) extracted, but the browser could not save the local extraction cache. Review the source before generating.`
          : `${ordered.length} file(s) extracted. Review and edit the source before generating.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not extract these files.";
      setMessage(message);
      for (const item of candidates) {
        setUploadQueue((current) => current.map((entry) => entry.id === item.id && entry.status !== "done" ? { ...entry, status: "error", error: message } : entry));
      }
    } finally {
      setExtracting(false);
      setBusy(false);
    }
  }

  function updatePane(event: React.PointerEvent<HTMLDivElement>, index: number) {
    event.currentTarget.setPointerCapture(event.pointerId);
    const start = event.clientX;
    const initial = [...paneSizes];
    const width = event.currentTarget.parentElement?.getBoundingClientRect().width ?? 1;
    const move = (pointer: PointerEvent) => {
      const delta = ((pointer.clientX - start) / width) * 100;
      const left = index === 0 ? Math.max(20, Math.min(42, initial[0] + delta)) : initial[0];
      const middle = index === 0
        ? Math.max(25, Math.min(48, initial[1] + initial[0] - left))
        : Math.max(25, Math.min(48, initial[1] + delta));
      const right = 100 - left - middle;
      if (right >= 25) setPaneSizes([left, middle, right]);
    };
    const stop = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", stop); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", stop);
  }

  function download() {
    const href = URL.createObjectURL(new Blob([exportAnki(pickedExport, deck)], { type: "text/plain;charset=utf-8" }));
    const anchor = document.createElement("a"); anchor.href = href; anchor.download = `${deck.replace(/[^a-z0-9-_]+/gi, "_")}.txt`; anchor.click(); URL.revokeObjectURL(href);
  }

  const updateGold = (id: string, update: Partial<GoldExample>) => setExamples((current) => current.map((example) => example.id === id ? { ...example, ...update } : example));

  function focusWorkspace() {
    const steps: WorkspaceStep[] = ["add", "check", "review", "export"];
    const draftCount = cards.filter((card) => card.status === "draft").length;
    const acceptedCount = accepted.length;
    const currentIndex = cards.findIndex((card) => card.id === selected?.id);
    const clozeIndexes = selected ? [...new Set(parseClozes(selected.text).map((cloze) => cloze.index))].sort((a, b) => a - b) : [];
    const currentClozeIndex = clozeIndexes.includes(clozeIndex) ? clozeIndex : clozeIndexes[0] ?? 1;
    const canCheck = Boolean(sourceText.trim()) && !busy && !extracting && !hasPendingUploads;
    const privacyNote = privacyBanner && <div className="focus-privacy"><ShieldCheck size={15} /><span>Photos and slides may contain patient identifiers. Remove or crop them first.</span><button aria-label="Dismiss privacy reminder" onClick={() => setPrivacyBanner(false)}><X size={15} /></button></div>;
    const stepper = <nav className="focus-stepper" aria-label="Workspace steps">{steps.map((step, index) => {
      const titles = ["Add", "Check", "Review", "Export"];
      const complete = steps.indexOf(workspaceStep) > index;
      const allowed = step === "add" || (step === "check" && Boolean(sourceText.trim())) || (step === "review" && cards.length > 0) || (step === "export" && acceptedCount > 0);
      return <button key={step} type="button" className={`step-node ${workspaceStep === step ? "current" : ""} ${complete ? "complete" : ""}`} aria-current={workspaceStep === step ? "step" : undefined} disabled={!allowed} onClick={() => navigateStep(step)}><span className="step-number">{complete ? <Check size={15} /> : index + 1}</span><span>{titles[index]}</span></button>;
    })}</nav>;

    let panel: React.ReactNode;
    if (workspaceStep === "add") {
      panel = <section className="focus-panel add-panel">
        <header className="focus-heading"><button className="focus-options-trigger" type="button" onClick={() => setShowOptions(true)}><Settings2 size={15} /> Options</button><p className="eyebrow">NEW SESSION</p><h1>Paste your notes, we’ll turn them into cards.</h1><p>Start with text or add a document, slides, PDF, or image.</p></header>
        {privacyNote}
        <div className="focus-stats"><div><strong>{cards.length}</strong><span>cards</span></div><div><strong>{acceptedCount}</strong><span>kept</span></div><div><strong>{examples.length}</strong><span>gold examples</span></div></div>
        <div className="add-content">
          <label className="focus-source-title">Session name<input value={sourceTitle} onChange={(event) => { setSourceTitle(event.target.value); setSource((old) => ({ ...old, title: event.target.value })); }} placeholder="Name this source" /></label>
          <label className="focus-paste">Paste notes{!sourceText && <span className="paste-empty-note"><EmptyIllustration kind="source" />Your source starts here</span>}<textarea value={sourceText} onChange={(event) => { setSourceText(event.target.value); setSource((old) => ({ ...old, title: sourceTitle, rawText: event.target.value })); }} placeholder="Paste or type your study notes here…" /></label>
          <div className={`focus-drop ${draggingFiles ? "dragging" : ""}`} onDragEnter={(event) => { event.preventDefault(); setDraggingFiles(true); }} onDragOver={(event) => event.preventDefault()} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDraggingFiles(false); }} onDrop={(event) => { event.preventDefault(); setDraggingFiles(false); addFiles(event.dataTransfer.files); }} onPaste={(event) => { const images = Array.from(event.clipboardData.files).filter((file) => file.type.startsWith("image/")); if (images.length) { event.preventDefault(); addFiles(images); } }} tabIndex={0} role="group" aria-label="Drop or paste files to extract">
            <input ref={fileRef} hidden type="file" multiple accept=".txt,.md,.docx,.pdf,.pptx,.jpg,.jpeg,.png,.webp,.gif,.heic,.heif" onChange={(event) => { if (event.target.files) addFiles(event.target.files); event.target.value = ""; }} />
            <div className="drop-copy"><Upload size={19} /><strong>Drop files here, paste an image, or browse</strong><small>Text, Word, PDF, PowerPoint, and images · up to 25 MB each</small></div>
            <Button type="button" variant="secondary" onClick={() => fileRef.current?.click()} disabled={extracting}>Browse files</Button>
          </div>
          {uploadQueue.length > 0 && <div className="focus-queue" aria-label="File extraction queue">{uploadQueue.map((item, index) => {
            const extension = item.file.name.split(".").pop()?.toLowerCase();
            const ImageIcon = extension && ["jpg", "jpeg", "png", "webp", "gif", "heic", "heif"].includes(extension) ? FileImage : FileText;
            return <article className={`upload-item ${item.status}`} key={item.id}><ImageIcon size={16} /><div className="upload-item-main"><div className="upload-item-title"><strong title={item.file.name}>{item.file.name}</strong><span>{item.status}</span></div><small>{formatBytes(item.file.size)} → {item.optimizedSize === undefined ? "—" : formatBytes(item.optimizedSize)}</small>{item.status === "optimizing" || item.status === "extracting" ? <progress max={100} value={item.progress} /> : null}{item.prepared?.pdfSummary && <small>{item.prepared.pdfSummary.textPages} text pages, {item.prepared.pdfSummary.scannedPages} scanned pages</small>}{item.error && <small className="upload-error">{item.error}</small>}{extension === "pdf" && <label className="upload-option">Pages <input aria-label={`Page range for ${item.file.name}`} placeholder="All (max 60)" value={item.pageRange} disabled={extracting} onChange={(event) => setUploadQueue((current) => current.map((entry) => entry.id === item.id ? { ...entry, pageRange: event.target.value, prepared: undefined, forceReextract: true, status: "queued" } : entry))} /></label>}{extension === "pptx" && <><label className="upload-option"><input type="checkbox" checked={item.includeSlideImages} disabled={extracting} onChange={(event) => setUploadQueue((current) => current.map((entry) => entry.id === item.id ? { ...entry, includeSlideImages: event.target.checked, prepared: undefined, forceReextract: true, status: "queued" } : entry))} /> Include slide images</label><small className="slide-hint">Slides that are mostly diagrams extract better if you export them to PDF first.</small></>}{item.status === "done" && <button className="reextract-button" disabled={extracting} onClick={() => setUploadQueue((current) => current.map((entry) => entry.id === item.id ? { ...entry, status: "queued", forceReextract: true, prepared: undefined } : entry))}>Re-extract</button>}</div><div className="upload-item-controls"><button title="Move up" aria-label={`Move ${item.file.name} up`} disabled={index === 0 || extracting} onClick={() => moveUpload(index, -1)}><ArrowUp size={15} /></button><button title="Move down" aria-label={`Move ${item.file.name} down`} disabled={index === uploadQueue.length - 1 || extracting} onClick={() => moveUpload(index, 1)}><ArrowDown size={15} /></button><button title="Remove file" aria-label={`Remove ${item.file.name}`} disabled={extracting} onClick={() => setUploadQueue((current) => current.filter((entry) => entry.id !== item.id))}><X size={15} /></button></div></article>;
          })}{extractionEstimate && <p className="extract-estimate">{extractionEstimate}</p>}<div className="extract-controls"><span>{aiExtractionCount} AI-extracted pages/images this session</span><Button type="button" variant="secondary" onClick={() => void extractUploads()} disabled={extracting || !hasPendingUploads}>{extracting ? <LoaderCircle size={15} /> : <FileImage size={15} />}{extracting ? "Extracting" : "Prepare & extract"}</Button></div></div>}
        </div>
      </section>;
    } else if (workspaceStep === "check") {
      panel = <section className="focus-panel check-panel">
        <header className="focus-heading"><button className="focus-options-trigger" type="button" onClick={() => setShowOptions(true)}><Settings2 size={15} /> Options</button><p className="eyebrow">STEP 02 · SOURCE CHECK</p><h1>Make the source yours.</h1><p>Review the extracted text. Fix uncertain words before we build cards.</p></header>
        {privacyNote}
        {sourceWordCount > 1500 && <div className="banner warning"><AlertTriangle size={17} /><span>{sourceWordCount.toLocaleString()} words · split into {chunks.length} heading-based chunks.</span><label><input type="checkbox" checked={chunking} onChange={(event) => setChunking(event.target.checked)} /> Auto-chunk</label></div>}
        <div className="check-meta"><span>{sourceWordCount.toLocaleString()} words</span><span>Uncertain text is highlighted for review</span></div>
        <div className="check-editor"><div ref={overlayRef} className="source-underlay" aria-hidden>{markedSource(sourceText, selected?.sourceQuote ?? "")}</div><textarea ref={sourceRef} className="source-input" value={sourceText} onChange={(event) => { setSourceText(event.target.value); setSource((old) => ({ ...old, title: sourceTitle, rawText: event.target.value })); }} onScroll={(event) => { if (overlayRef.current) overlayRef.current.scrollTop = event.currentTarget.scrollTop; }} aria-label="Review and edit extracted source text" spellCheck={false} /></div>
        {message && <div className="focus-message" role={generationFailed ? "alert" : "status"}>{message}<button aria-label="Dismiss message" onClick={() => setMessage("")}><X size={15} /></button></div>}
        {busy && <div className="generating-state" role="status"><p className="eyebrow">BUILDING SOURCE-BACKED CARDS</p><h2>Turning your notes into prompts…</h2><div className="generating-blanks" aria-hidden><i /><i /><i /></div><p>We’re keeping every card anchored to the text you reviewed.</p></div>}
      </section>;
    } else if (workspaceStep === "review" && cards.length > 0 && draftCount === 0) {
      panel = <section className="focus-panel finish-panel"><EmptyIllustration kind="reviewed" /><p className="eyebrow">SESSION COMPLETE</p><h1>All reviewed.</h1><p>{acceptedCount} accepted · {cards.filter((card) => card.status === "rejected").length} set aside</p><p className="finish-note">Every card you kept is ready for your study deck.</p></section>;
    } else if (workspaceStep === "review") {
      panel = <section className="focus-panel review-panel">
        <header className="review-heading"><div><p className="eyebrow">STEP 03 · CARD REVIEW</p><h1>One card at a time.</h1><p>Keep what helps. Set aside what doesn’t.</p></div><div className="review-tools"><button className="btn btn-secondary" type="button" onClick={() => setShowAllCards(true)}><Library size={16} /> All cards</button><button className="btn btn-secondary" type="button" onClick={() => setShowSourceQuote(true)}><BookOpen size={16} /> Show source</button></div></header>
        {selected ? <div className="review-stage">
          <div className="review-progress"><span>{Math.max(1, currentIndex + 1)} <i>of</i> {cards.length}</span><span>{draftCount} to review</span><div className="progress-track"><i style={{ width: `${Math.min(100, ((currentIndex + 1) / Math.max(1, cards.length)) * 100)}%` }} /></div></div>
          <article className="index-card">
            <span className="cloze-tag">c{currentClozeIndex}</span>
            <div className="card-stamps"><span className={`paper-chip ${selected.paper.toLowerCase()}`}>{selected.paper}</span><span className="discipline-chip">{selected.discipline}</span>{selected.needsVerification && <span className="verify-stamp">VERIFY</span>}</div>
            <div className="cloze-switcher" aria-label="Choose cloze number">{clozeIndexes.map((index) => <button key={index} type="button" aria-pressed={currentClozeIndex === index} onClick={() => { setClozeIndex(index); setShowCardBack(false); }}>c{index}</button>)}</div>
            {reviewEditing ? <div className="review-edit-fields"><label>Card text<textarea ref={cardRef} value={selected.text} onChange={(event) => updateCard({ text: event.target.value })} /></label><label>Back extra<textarea value={selected.extra} onChange={(event) => updateCard({ extra: event.target.value })} /></label><div><label>Paper<select value={selected.paper} onChange={(event) => updateCard({ paper: event.target.value as Card["paper"] })}><option>P1</option><option>P2</option></select></label><label>Discipline<select value={selected.discipline} onChange={(event) => updateCard({ discipline: event.target.value as Card["discipline"] })}>{["Medicine", "Surgery", "OG", "Paeds", "CommunityHealth", "BasicScience"].map((item) => <option key={item}>{item}</option>)}</select></label></div><button type="button" className="btn btn-secondary" onClick={() => setReviewEditing(false)}>Done editing</button></div> : <div className="index-card-body"><div className="face-toggle"><button type="button" aria-pressed={!showCardBack} onClick={() => setShowCardBack(false)}>Front</button><button type="button" aria-pressed={showCardBack} onClick={() => setShowCardBack(true)}>Back</button></div><div key={showCardBack ? "back" : "front"} className="card-copy-large">{showCardBack ? <>{renderClozePreview(selected.text, "back", currentClozeIndex)}{selected.extra && <p className="back-extra">{selected.extra}</p>}</> : renderClozePreview(selected.text, "front", currentClozeIndex)}</div><div className="card-lint">{selected.lintFlags.length ? selected.lintFlags.map((flag) => <span key={flag} className="lint-chip"><AlertTriangle size={13} />{flag}</span>) : <span className="lint-clear"><Check size={13} /> Lint clear</span>}</div></div>}
          </article>
          <div className="review-actions"><button type="button" className="btn btn-danger" onClick={() => setStatus("rejected")}><X size={16} /> Reject</button><button type="button" className="btn btn-secondary edit-card-action" onClick={() => { setReviewEditing(true); setTimeout(() => cardRef.current?.focus(), 0); }}><Settings2 size={16} /> Edit</button><button type="button" className="btn btn-accept" onClick={() => setStatus("accepted")}><Check size={16} /> Accept</button></div>
        </div> : <div className="empty-state"><EmptyIllustration kind="cards" /><h2>No cards to review yet.</h2><p>Check your source and generate a set to begin.</p></div>}
        {showSourceQuote && <div className="drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowSourceQuote(false); }}><section className="source-drawer" role="dialog" aria-modal="true" aria-labelledby="source-drawer-title"><header><div><p className="eyebrow">SOURCE PASSAGE</p><h2 id="source-drawer-title">Where this card came from</h2></div><button className="icon-button" aria-label="Close source passage" onClick={() => setShowSourceQuote(false)}><X size={19} /></button></header><blockquote>{selected?.sourceQuote}</blockquote><div className="source-context">{selected?.sourceQuote && sourceText.includes(selected.sourceQuote) ? <>{sourceText.slice(Math.max(0, sourceText.indexOf(selected.sourceQuote) - 180), sourceText.indexOf(selected.sourceQuote))}<mark>{selected.sourceQuote}</mark>{sourceText.slice(sourceText.indexOf(selected.sourceQuote) + selected.sourceQuote.length, sourceText.indexOf(selected.sourceQuote) + selected.sourceQuote.length + 180)}</> : "The source passage is not present in the current text."}</div></section></div>}
        {showAllCards && <div className="drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowAllCards(false); }}><section className="cards-drawer" role="dialog" aria-modal="true" aria-labelledby="all-cards-title"><header><div><p className="eyebrow">SESSION DECK</p><h2 id="all-cards-title">All cards · {cards.length}</h2></div><button className="icon-button" aria-label="Close all cards" onClick={() => setShowAllCards(false)}><X size={19} /></button></header><div>{cards.map((card, index) => <button type="button" key={card.id} className={`drawer-card ${card.id === selected?.id ? "selected" : ""}`} onClick={() => { setSelectedId(card.id); setFilter("all"); setShowAllCards(false); }}><span className="card-number">{String(index + 1).padStart(2, "0")}</span><span>{previewClozes(card.text, "front")}</span><span className={`status-chip ${card.status}`}>{card.status}</span></button>)}</div></section></div>}
      </section>;
    } else {
      panel = <section className="focus-panel export-panel"><header className="focus-heading"><p className="eyebrow">STEP 04 · TAKE IT WITH YOU</p><h1>Your study deck, ready.</h1><p>Only accepted cards are included. Drafts and rejected cards stay here.</p></header><div className="export-summary"><div><strong>{acceptedCount}</strong><span>accepted</span></div><div><strong>{cards.filter((card) => card.status === "rejected").length}</strong><span>set aside</span></div><div><strong>{cards.filter((card) => card.needsVerification).length}</strong><span>verify</span></div><div><strong>{draftCount}</strong><span>still in draft</span></div></div><div className="focus-export-layout"><div className="focus-export-options"><label className="focus-source-title">Deck name<input value={deck} onChange={(event) => setDeck(event.target.value)} /></label><div className="focus-export-list"><header><strong>Accepted cards</strong><button className="link-button" type="button" onClick={() => setExportIds(accepted.map((card) => card.id))}>Select all</button></header>{accepted.map((card, index) => <label key={card.id} className="focus-export-row"><input type="checkbox" checked={exportIds.includes(card.id)} onChange={(event) => setExportIds((list) => event.target.checked ? [...list, card.id] : list.filter((id) => id !== card.id))} /><span><strong>{index + 1}. {previewClozes(card.text, "front")}</strong><small>{card.paper} · {card.discipline}</small></span></label>)}{!accepted.length && <p className="empty">Accept some cards to prepare an export.</p>}</div></div><pre className="focus-export-preview">{exportAnki(pickedExport, deck)}</pre></div></section>;
    }

    const titles: Record<WorkspaceStep, string> = { add: "Add", check: "Check", review: "Review", export: "Export" };
    return <section className={`focus-workspace focus-${workspaceStep}`} aria-label={`${titles[workspaceStep]} step`}>
      {stepper}
      <AnimatePresence mode="wait" initial={false}><motion.div key={`${workspaceStep}-${busy}`} className="focus-screen" initial={{ opacity: 0, x: reduceMotion || systemReducedMotion ? 0 : 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: reduceMotion || systemReducedMotion ? 0 : -8 }} transition={{ duration: transitionDuration }}>{panel}</motion.div></AnimatePresence>
      <footer className="focus-actions">{workspaceStep !== "add" && <Button type="button" variant="secondary" onClick={() => navigateStep(steps[Math.max(0, steps.indexOf(workspaceStep) - 1)])}><ChevronLeft size={17} /> Back</Button>}<span className="focus-action-spacer" />{workspaceStep === "add" && <Button type="button" onClick={() => navigateStep("check")} disabled={!canCheck}>Next <ChevronRight size={17} /></Button>}{workspaceStep === "check" && <Button type="button" onClick={() => void generate()} disabled={!canCheck}>{busy ? <><LoaderCircle size={16} /> Generating</> : <>{generationFailed ? <AlertTriangle size={16} /> : <Sparkles size={16} />}{generationFailed ? "Retry" : "Generate cards"}</>}</Button>}{workspaceStep === "review" && draftCount === 0 && cards.length > 0 && <Button type="button" onClick={() => navigateStep("export")}>Prepare export <ChevronRight size={17} /></Button>}{workspaceStep === "export" && <Button type="button" onClick={download} disabled={!pickedExport.length}><ArrowDownToLine size={17} /> Download Anki .txt</Button>}</footer>
      {showOptions && <div className="drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowOptions(false); }}><section className="source-drawer options-drawer" role="dialog" aria-modal="true" aria-labelledby="options-title"><header><div><p className="eyebrow">SESSION PREFERENCES</p><h2 id="options-title">Options</h2></div><button className="icon-button" aria-label="Close options" onClick={() => setShowOptions(false)}><X size={19} /></button></header><div className="options-fields"><label>Generation provider<select value={provider} onChange={(event) => { const next = event.target.value as LlmProviderId; setProvider(next); setModel(DEFAULT_LLM_MODELS[next]); }}><option value="gemini">Gemini</option><option value="anthropic">Anthropic</option></select></label><label>Generation model<select value={model} onChange={(event) => setModel(event.target.value as LlmModelId)}>{LLM_MODELS.filter((candidate) => candidate.provider === provider).map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.label}</option>)}</select></label><label>Deck name<input value={deck} onChange={(event) => setDeck(event.target.value)} /></label><p>Tip: split long notes by heading. Every generated card is checked against the source before it reaches your review.</p></div></section></div>}
    </section>;
  }

  function workspace() {
    if (workspaceLayout === "focus") return focusWorkspace();
    return <section className="workspace">
      <header className="workspace-head"><div><div className="eyebrow">MDCG STAGE 1 · THEORY</div><h1>Study workspace</h1></div><div className="head-actions"><span className="stat"><i className="dot" />{cards.filter((card) => card.status === "draft").length} to review</span><span className="stat"><i className="dot green" />{accepted.length} accepted</span><Button type="button" onClick={() => void generate()} disabled={busy || extracting || hasPendingUploads}>{busy ? <LoaderCircle size={15} /> : <Sparkles size={15} />}{busy ? "Working" : "Generate cards"}</Button></div></header>
      {privacyBanner && <div className="banner"><ShieldCheck size={16} /><span><strong>Photos and slides can contain patient identifiers.</strong> Remove or crop them first; image metadata is stripped, and extracted text is scrubbed for review.</span><button onClick={() => setPrivacyBanner(false)} aria-label="Dismiss privacy banner"><X size={14} /></button></div>}
      {sourceWordCount > 1500 && <div className="banner warning"><AlertTriangle size={16} /><span>{sourceWordCount.toLocaleString()} words · split into {chunks.length} heading-based chunks.</span><label><input type="checkbox" checked={chunking} onChange={(event) => setChunking(event.target.checked)} /> Auto-chunk</label></div>}
      {message && <div className="message" role="status">{message}<button onClick={() => setMessage("")} aria-label="Dismiss"><X size={14} /></button></div>}
      <div className="workbench" style={{ gridTemplateColumns: `${paneSizes[0]}fr 8px ${paneSizes[1]}fr 8px ${paneSizes[2]}fr` }}>
        <section className="pane source-pane"><header className="pane-head"><div className="pane-title"><span className="pane-symbol source-symbol"><FileText size={15} /></span><span><strong>Source material</strong><small>{sourceWordCount.toLocaleString()} words</small></span></div><div className="pane-tools"><button title="Choose files to extract" onClick={() => fileRef.current?.click()}><Upload size={15} /></button><button title="Clear source" onClick={() => { setSourceText(""); setSourceTitle(""); }}><Trash2 size={14} /></button></div><input ref={fileRef} hidden type="file" multiple accept=".txt,.md,.docx,.pdf,.pptx,.jpg,.jpeg,.png,.webp,.gif,.heic,.heif" onChange={(event) => { if (event.target.files) addFiles(event.target.files); event.target.value = ""; }} /></header>
          <div className={`extract-zone ${draggingFiles ? "dragging" : ""}`} onDragEnter={(event) => { event.preventDefault(); setDraggingFiles(true); }} onDragOver={(event) => event.preventDefault()} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDraggingFiles(false); }} onDrop={(event) => { event.preventDefault(); setDraggingFiles(false); addFiles(event.dataTransfer.files); }} onPaste={(event) => { const images = Array.from(event.clipboardData.files).filter((file) => file.type.startsWith("image/")); if (images.length) { event.preventDefault(); addFiles(images); } }} tabIndex={0} role="group" aria-label="Add files to extract">
            <div className="extract-zone-head"><Upload size={15} /><span><strong>Drop files, paste an image, or browse</strong><small>Text, Word, PDF, PowerPoint, and images · up to 25 MB each</small></span><Button type="button" onClick={() => fileRef.current?.click()} disabled={extracting}>Browse</Button></div>
            <p className="extract-privacy"><ShieldCheck size={12} /> Photos and slides may contain patient identifiers. Remove or crop them first.</p>
            {uploadQueue.length > 0 && <div className="upload-queue" aria-label="File extraction queue">
              {uploadQueue.map((item, index) => {
                const extension = item.file.name.split(".").pop()?.toLowerCase();
                const ImageIcon = extension && ["jpg", "jpeg", "png", "webp", "gif", "heic", "heif"].includes(extension) ? FileImage : FileText;
                return <article className={`upload-item ${item.status}`} key={item.id}>
                  <ImageIcon size={15} /><div className="upload-item-main"><div className="upload-item-title"><strong title={item.file.name}>{item.file.name}</strong><span>{item.status}</span></div>
                    <small>{formatBytes(item.file.size)} → {item.optimizedSize === undefined ? "—" : formatBytes(item.optimizedSize)}</small>
                    {item.status === "optimizing" || item.status === "extracting" ? <progress max={100} value={item.progress} /> : null}
                    {item.prepared?.pdfSummary && <small>{item.prepared.pdfSummary.textPages} text pages, {item.prepared.pdfSummary.scannedPages} scanned pages ({item.prepared.pdfSummary.selectedPages} selected)</small>}
                    {item.error && <small className="upload-error">{item.error}</small>}
                    {extension === "pdf" && <label className="upload-option">Pages <input aria-label={`Page range for ${item.file.name}`} placeholder="All (max 60)" value={item.pageRange} disabled={extracting} onChange={(event) => setUploadQueue((current) => current.map((entry) => entry.id === item.id ? { ...entry, pageRange: event.target.value, prepared: undefined, forceReextract: true, status: "queued" } : entry))} /></label>}
                    {extension === "pptx" && <><label className="upload-option"><input type="checkbox" checked={item.includeSlideImages} disabled={extracting} onChange={(event) => setUploadQueue((current) => current.map((entry) => entry.id === item.id ? { ...entry, includeSlideImages: event.target.checked, prepared: undefined, forceReextract: true, status: "queued" } : entry))} /> Include slide images</label><small className="slide-hint">Slides that are mostly diagrams extract better if you export them to PDF first.</small></>}
                    {item.status === "done" && <button className="reextract-button" disabled={extracting} onClick={() => setUploadQueue((current) => current.map((entry) => entry.id === item.id ? { ...entry, status: "queued", forceReextract: true, prepared: undefined } : entry))}>Re-extract</button>}
                  </div>
                  <div className="upload-item-controls"><button title="Move up" aria-label={`Move ${item.file.name} up`} disabled={index === 0 || extracting} onClick={() => moveUpload(index, -1)}><ArrowUp size={13} /></button><button title="Move down" aria-label={`Move ${item.file.name} down`} disabled={index === uploadQueue.length - 1 || extracting} onClick={() => moveUpload(index, 1)}><ArrowDown size={13} /></button><button title="Remove file" aria-label={`Remove ${item.file.name}`} disabled={extracting} onClick={() => setUploadQueue((current) => current.filter((entry) => entry.id !== item.id))}><X size={13} /></button></div>
                </article>;
              })}
              {extractionEstimate && <p className="extract-estimate">{extractionEstimate}</p>}
              <div className="extract-controls"><span>{aiExtractionCount} AI-extracted pages/images this session</span><Button type="button" onClick={() => void extractUploads()} disabled={extracting || !hasPendingUploads}>{extracting ? <LoaderCircle size={13} /> : <FileImage size={13} />}{extracting ? "Extracting" : "Prepare & extract"}</Button></div>
            </div>}
          </div>
          <input className="source-name" value={sourceTitle} onChange={(event) => setSourceTitle(event.target.value)} aria-label="Source title" placeholder="Name this source" />
          <div className="source-wrap"><div ref={overlayRef} className="source-underlay" aria-hidden>{markedSource(sourceText, selected?.sourceQuote ?? "")}</div><textarea ref={sourceRef} className="source-input" value={sourceText} onChange={(event) => { setSourceText(event.target.value); setSource((old) => ({ ...old, title: sourceTitle, rawText: event.target.value })); }} onScroll={(event) => { if (overlayRef.current) overlayRef.current.scrollTop = event.currentTarget.scrollTop; }} aria-label="Paste study material" spellCheck={false} /></div>
          <footer className="source-foot"><span><FileText size={12} /> Paste or extract files</span><button onClick={() => fileRef.current?.click()}>Browse files <ChevronRight size={12} /></button></footer>
        </section>
        <div className="grab" role="separator" aria-label="Resize source pane" onPointerDown={(event) => updatePane(event, 0)}><i /></div>
        <section className="pane card-pane"><header className="pane-head"><div className="pane-title"><span className="pane-symbol list-symbol"><ClipboardCheck size={15} /></span><span><strong>Generated cards</strong><small>{shownCards.length} cards · {cards.filter((card) => card.lintFlags.length).length} with lint flags</small></span></div><button className="icon-button" title="Cards are never auto-accepted" onClick={() => setMessage("Review each card before accepting.")}><CircleHelp size={15} /></button></header>
          <div className="filter-row">{["all", "draft", "accepted", "rejected"].map((status) => <button key={status} className={filter === status ? "active" : ""} onClick={() => setFilter(status)}>{status === "all" ? "All" : status[0].toUpperCase() + status.slice(1)} <em>{status === "all" ? cards.length : cards.filter((card) => card.status === status).length}</em></button>)}</div>
          <div className="card-list"><AnimatePresence initial={false}>{shownCards.length ? shownCards.map((card, index) => <motion.button layout key={card.id} className={`card-row ${card.id === selected?.id ? "selected" : ""}`} onClick={() => setSelectedId(card.id)} aria-pressed={card.id === selected?.id} initial={{ opacity: 0, x: -5 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 9 }} transition={{ duration: transitionDuration }}><span className="card-number">{String(index + 1).padStart(2, "0")}</span><span className="card-copy"><p>{previewClozes(card.text, "front")}</p><span className="chips"><span className={`chip ${card.status}`}>{card.status}</span><span className="chip">{card.paper}</span><span className="chip">{card.discipline}</span>{card.needsVerification && <span className="chip verify">Verify</span>}</span></span>{card.lintFlags.length > 0 && <span className="flag-count" title={card.lintFlags.join("; ")}>{card.lintFlags.length} ⚑</span>}</motion.button>) : <div className="empty">No {filter} cards. Change the filter or generate cards.</div>}</AnimatePresence></div>
          <div className="shortcuts"><span><kbd>A</kbd> Accept</span><span><kbd>R</kbd> Reject</span><span><kbd>E</kbd> Edit</span><span><kbd>J</kbd>/<kbd>K</kbd> Next/prev</span></div>
        </section>
        <div className="grab" role="separator" aria-label="Resize editor pane" onPointerDown={(event) => updatePane(event, 1)}><i /></div>
        <section className="pane editor-pane">{selected ? <><header className="editor-head"><div className="pane-title"><span className="pane-symbol"><FlaskConical size={15} /></span><span><strong>Card editor</strong><small>{selected.id.startsWith("sample") ? "Sample card" : "Generated card"}</small></span></div><div><button className="icon-button" title="Previous card (K)" onClick={() => moveCard(-1)}><ChevronLeft size={16} /></button><button className="icon-button" title="Next card (J)" onClick={() => moveCard(1)}><ChevronRight size={16} /></button></div></header>
          <div className="editor-scroll"><label className="field-label" htmlFor="cloze-text">Cloze text <span>Use {"{{c1::answer}}"}</span></label><textarea ref={cardRef} id="cloze-text" className="editor-text" value={selected.text} onChange={(event) => updateCard({ text: event.target.value })} />
            <div className="preview"><header className="preview-head"><div><small>LIVE PREVIEW</small><strong>Anki cloze cards</strong></div></header><div className="cloze-preview-list">{[...new Set(parseClozes(selected.text).map((cloze) => cloze.index))].sort((a, b) => a - b).map((index) => <motion.article key={`${selected.id}-${index}`} className="cloze-preview-card" initial={{ opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: transitionDuration }}><header><span>c{index}</span><small>ONE CARD PER CLOZE INDEX</small></header><div className="preview-face"><small>FRONT</small><p>{previewClozes(selected.text, "front", index)}</p></div><div className="preview-face"><small>BACK</small><p>{previewClozes(selected.text, "back", index)}</p></div></motion.article>)}</div></div>
            <label className="field-label" htmlFor="extra-text">Back extra</label><textarea id="extra-text" className="extra-text" value={selected.extra} onChange={(event) => updateCard({ extra: event.target.value })} />
            <div className="meta-grid"><label>Paper<select value={selected.paper} onChange={(event) => updateCard({ paper: event.target.value as Card["paper"] })}><option value="P1">Paper 1</option><option value="P2">Paper 2</option></select></label><label>Discipline<select value={selected.discipline} onChange={(event) => updateCard({ discipline: event.target.value as Card["discipline"] })}>{["Medicine", "Surgery", "OG", "Paeds", "CommunityHealth", "BasicScience"].map((item) => <option key={item}>{item}</option>)}</select></label></div>
            <label className="field-label" htmlFor="tags-input">Tags</label><input id="tags-input" className="tags-input" value={selected.tags.join(", ")} onChange={(event) => updateCard({ tags: event.target.value.split(",").map((tag) => tag.trim()).filter(Boolean) })} />
            <div className="quote-box"><header><span><BookOpen size={12} /> Source quote</span><small>highlighted in source</small></header><p>{selected.sourceQuote}</p></div>
            {selected.needsVerification && <div className="verify-note"><AlertTriangle size={14} /> {selected.verificationReason ?? "Check against a current source."}</div>}
            <div className="lint-area"><header><span>Deterministic lint</span><span>{selected.lintFlags.length ? `${selected.lintFlags.length} flags` : "Clear"}</span></header>{selected.lintFlags.length ? selected.lintFlags.map((flag) => <p key={flag}><AlertTriangle size={12} /> {flag}</p>) : <p className="ok"><Check size={12} /> No lint issues detected</p>}</div>
          </div><footer className="editor-actions"><button className="btn btn-secondary" onClick={() => void saveExample()}><Plus size={14} /> Gold example</button><span className="spacer" /><button className="btn btn-danger" onClick={() => setStatus("rejected")}><X size={14} /> Reject</button><button className="btn btn-accept" onClick={() => setStatus("accepted")}><Check size={14} /> Accept</button></footer>
        </> : <div className="empty">Select a card to edit.</div>}</section>
      </div>
      <footer className="statusbar"><span><Keyboard size={12} /> Shortcuts</span><span><kbd>A</kbd> accept</span><span><kbd>R</kbd> reject</span><span><kbd>E</kbd> edit</span><span><kbd>J</kbd>/<kbd>K</kbd> navigate</span><span className="spacer" /><span>Source-backed · never auto-accepted</span></footer>
    </section>;
  }

  function secondaryPage() {
    if (screen === "examples") return <section className="content"><header className="page-head"><div><div className="eyebrow">FEW-SHOT LIBRARY</div><h1>Gold examples</h1><p>Corrected cards influence future generations. Relevant examples are injected first.</p></div><span className="badge">{examples.length} examples</span></header><div className="tool-row"><label className="search"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search snippets, cards, and notes" /></label><button className="btn btn-primary" onClick={() => { const item = { id: crypto.randomUUID(), inputSnippet: "", cardText: "", cardExtra: "", note: "", createdAt: new Date().toISOString() }; setExamples((list) => [item, ...list]); setEditGold(item.id); }}><Plus size={15} /> Add example</button></div><div className="list-panel">{examples.filter((item) => `${item.inputSnippet} ${item.cardText} ${item.note}`.toLowerCase().includes(search.toLowerCase())).map((item) => <article className="gold-item" key={item.id}><GraduationCap size={17} color="var(--green)" />{editGold === item.id ? <div className="edit-gold"><label>Input snippet<textarea value={item.inputSnippet} onChange={(event) => updateGold(item.id, { inputSnippet: event.target.value })} /></label><label>Card text<textarea value={item.cardText} onChange={(event) => updateGold(item.id, { cardText: event.target.value })} /></label><label>Extra<textarea value={item.cardExtra} onChange={(event) => updateGold(item.id, { cardExtra: event.target.value })} /></label><label>Note<input value={item.note} onChange={(event) => updateGold(item.id, { note: event.target.value })} /></label><button className="btn btn-primary" onClick={() => void saveGoldEdit(item)}><Check size={14} /> Save changes</button></div> : <><div className="gold-body"><span className="gold-note">{item.note || "No note"}</span><p className="gold-source">{item.inputSnippet}</p><p className="gold-card">{item.cardText}</p><p>{item.cardExtra}</p></div><div className="gold-actions"><button className="icon-button" title="Edit" onClick={() => setEditGold(item.id)}><Settings2 size={14} /></button><button className="icon-button" title="Delete" onClick={() => void deleteExample(item.id)}><Trash2 size={14} /></button></div></>}</article>)}{examples.length === 0 && <div className="empty">Save a corrected review card to create the first example.</div>}</div></section>;
    if (screen === "rules") return <section className="content"><header className="page-head"><div><div className="eyebrow">GENERATION CONFIGURATION</div><h1>Generation rules</h1><p>Active instructions are included in every server-side generation prompt.</p></div><span className="badge">● Active</span></header><div className="panel"><header className="panel-head"><strong>{activeRules?.name ?? "MDCG Stage 1 defaults"}</strong><span>Markdown</span></header><textarea className="rules-editor" value={rules} onChange={(event) => setRules(event.target.value)} /><footer className="panel-foot"><span>{rules.split("\n").filter(Boolean).length} rules · {rules.length.toLocaleString()} characters</span><div><button className="btn btn-secondary" onClick={() => void saveRules(true)}>Reset defaults</button><button className="btn btn-primary" onClick={() => void saveRules()}>Save rules</button></div></footer></div></section>;
    if (screen === "export") return <section className="content"><header className="page-head"><div><div className="eyebrow">ANKI IMPORT</div><h1>Export accepted cards</h1><p>Only accepted cards are included. Drafts and rejected cards remain in your workspace.</p></div><span className="badge">{accepted.length} accepted</span></header><div className="export-grid"><div className="export-options"><label className="form-label">Deck name<input value={deck} onChange={(event) => setDeck(event.target.value)} /></label><div className="export-select"><header><strong>Cards to include</strong><button className="link-button" onClick={() => setExportIds(accepted.map((card) => card.id))}>Select all</button></header>{accepted.map((card) => <div className="export-card" key={card.id}><input type="checkbox" checked={exportIds.includes(card.id)} onChange={(event) => setExportIds((list) => event.target.checked ? [...list, card.id] : list.filter((id) => id !== card.id))} /><label><span>{previewClozes(card.text, "front")}</span><small>{card.paper} · {card.discipline}</small></label></div>)}{!accepted.length && <div className="empty">Accept reviewed cards to prepare an export.</div>}</div><button className="btn btn-primary" disabled={!pickedExport.length} onClick={download}><ArrowDownToLine size={15} /> Download Anki .txt</button></div><div className="panel export-preview"><header className="panel-head"><strong>Import preview</strong><span>{pickedExport.length} notes · tab-separated</span></header><pre>{exportAnki(pickedExport, deck)}</pre><div className="hint-row"><span><Check size={12} /> Cloze note type</span><span><Check size={12} /> Tags in column 3</span><span><Check size={12} /> Extra as HTML</span></div></div></div></section>;
    if (screen === "settings") return <section className="content"><header className="page-head"><div><div className="eyebrow">PREFERENCES</div><h1>Settings</h1><p>Preferences live in this browser. Study content stays on this machine by default.</p></div></header><div className="settings-list">
      <div className="setting-row"><span className="setting-icon"><FileText size={16} /></span><div className="setting-copy"><strong>Layout</strong><small>Focus keeps each workspace step in one screen. Classic shows the three-pane workspace.</small></div><select aria-label="Workspace layout" value={workspaceLayout} onChange={(event) => { const next = event.target.value as WorkspaceLayout; setWorkspaceLayout(next); localStorage.setItem("clozeforge-layout", next); }}><option value="focus">Focus (default)</option><option value="classic">Classic</option></select></div>
      <div className="setting-row"><span className="setting-icon"><Activity size={16} /></span><div className="setting-copy"><strong>Generation provider</strong><small>Choose Gemini or Anthropic for card generation.</small></div><select value={provider} onChange={(event) => { const nextProvider = event.target.value as LlmProviderId; setProvider(nextProvider); setModel(DEFAULT_LLM_MODELS[nextProvider]); }}><option value="gemini">Gemini</option><option value="anthropic">Anthropic</option></select></div><div className="setting-row"><span className="setting-icon"><FlaskConical size={16} /></span><div className="setting-copy"><strong>Generation model</strong><small>API keys remain server-side.</small></div><select value={model} onChange={(event) => setModel(event.target.value as LlmModelId)}>{LLM_MODELS.filter((candidate) => candidate.provider === provider).map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.label}</option>)}</select></div><div className="setting-row"><span className="setting-icon"><ArrowDownToLine size={16} /></span><div className="setting-copy"><strong>Default deck name</strong><small>Used in Anki export headers.</small></div><input type="text" value={deck} onChange={(event) => setDeck(event.target.value)} /></div><div className="setting-row"><span className="setting-icon"><ShieldCheck size={16} /></span><div className="setting-copy"><strong>Privacy reminder</strong><small>Show the patient identifier warning in the workspace.</small></div><label className="switch"><input type="checkbox" checked={privacyBanner} onChange={(event) => setPrivacyBanner(event.target.checked)} /><i /></label></div><div className="setting-row"><span className="setting-icon"><Activity size={16} /></span><div className="setting-copy"><strong>Reduce animations</strong><small>Disable non-essential movement.</small></div><label className="switch"><input type="checkbox" checked={reduceMotion} onChange={(event) => setReduceMotion(event.target.checked)} /><i /></label></div><div className="setting-row"><span className="setting-icon">{dark ? <Sun size={16} /> : <Moon size={16} />}</span><div className="setting-copy"><strong>Appearance</strong><small>Switch between light and dark workspace themes.</small></div><label className="switch"><input type="checkbox" checked={dark} onChange={(event) => setDark(event.target.checked)} /><i /></label></div><div className="local-note"><ShieldCheck size={15} /> <strong>Local-first storage.</strong> No analytics or third-party tracking.</div></div></section>;
    return <section className="content"><header className="page-head"><div><div className="eyebrow">GENERATION TRANSPARENCY</div><h1>Prompt inspector</h1><p>Inspect the exact system prompt and few-shot examples from the latest generation.</p></div><span className="badge">Server prompt</span></header>{!prompt ? <div className="empty">Generate cards to inspect the exact prompt and injected examples.</div> : <div className="prompt-grid"><div className="panel"><header className="panel-head"><strong>Exact system prompt</strong><span>{prompt.length.toLocaleString()} chars</span></header><pre className="prompt-text">{prompt}</pre></div><div className="panel"><header className="panel-head"><strong>Injected examples</strong><span>{injected.length}</span></header>{injected.map((item, index) => <article className="example-injected" key={item.id}><small>EXAMPLE {index + 1}</small><p>{item.inputSnippet}</p><blockquote>{item.cardText}</blockquote></article>)}</div></div>}</section>;
  }

  const title = navigation.find((item) => item.id === screen)?.name ?? "Prompt inspector";
  const screenContent = screen === "workspace" ? workspace() : secondaryPage();
  return <div className="shell"><aside className={`sidebar ${menuOpen ? "open" : ""}`}><a className="brand" href="#home" onClick={(event) => { event.preventDefault(); setScreen("workspace"); }}><span className="brand-mark"><i /><i /><i /></span><span><strong>ClozeForge</strong><small>MEDICAL STUDY STUDIO</small></span></a><AccountMenu /><div className="side-label">STUDY DESK</div><nav className="nav">{navigation.map((item) => { const Icon = item.icon; return <button key={item.id} className={screen === item.id ? "active" : ""} onClick={() => { setScreen(item.id); setMenuOpen(false); }}><Icon size={16} /><span>{item.name}</span>{item.id === "workspace" && <small className="nav-count">{cards.length}</small>}</button>; })}</nav><div className="side-bottom"><button className={`nav-item ${screen === "prompt" ? "active" : ""}`} onClick={() => setScreen("prompt")}><CircleHelp size={16} /><span>Prompt inspector</span></button><div className="exam-chip"><GraduationCap size={17} /><span><strong>Ghana MDCG</strong><small>Stage 1 · Theory</small></span><ChevronDown size={13} /></div><div className="local-state"><i /> Local study workspace</div></div></aside><main className="main"><header className="topbar"><div className="crumb"><button className="mobile-menu" onClick={() => setMenuOpen((open) => !open)} aria-label="Toggle navigation"><Menu size={18} /></button><span>ClozeForge</span><ChevronRight size={13} /><strong>{title}</strong></div><div className="top-actions"><span className="online"><i /> Autosaved locally</span><button title="Toggle theme" onClick={() => setDark((value) => !value)}>{dark ? <Sun size={15} /> : <Moon size={15} />}</button><span className="avatar">GS</span></div></header><AnimatePresence mode="wait" initial={false}><motion.div key={screen} initial={{ opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: transitionDuration }}>{screenContent}</motion.div></AnimatePresence></main></div>;
}