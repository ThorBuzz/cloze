import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { gsap } from "gsap";
import { ArrowRight, BookOpen, Clock3, FileText, Layers3, Stethoscope } from "lucide-react";
import { Button } from "@/components/ui";
import { textReveal01 } from "@/lib/text-reveal-01";
import pulmonologyCard from "@/components/ui/card-pulmonology.webp";
import cardiologyCard from "@/components/ui/card-cardiology.webp";
import pharmacologyCard from "@/components/ui/card-pharmacology.webp";
import endocrinologyCard from "@/components/ui/card-endocrinology.webp";
import nephrologyCard from "@/components/ui/card-nephrology.webp";

const problems = [
  {
    icon: Clock3,
    title: "Manual card-making burns out your block.",
    text: "Formatting Anki syntax and hunting for high-yield phrasing eats the time you should spend actually testing yourself.",
  },
  {
    icon: BookOpen,
    title: "Passive highlighting fades before exam day.",
    text: "Rereading dense slides feels productive until a vignette forces you to pull the exact mechanism from memory.",
  },
  {
    icon: Stethoscope,
    title: "Generic AI tools miss the clinical clue.",
    text: "Standard summarizers spit out trivia. Cloze targets the differentiating findings, next best steps, and drug mechanisms examiners actually test.",
  },
];

const steps = [
  {
    icon: FileText,
    number: "01",
    title: "Drop in your material",
    text: "Upload lecture slides, type a topic, or paste raw notes from any organ system.",
  },
  {
    icon: Layers3,
    number: "02",
    title: "Get clinical cloze cards",
    text: "Cloze structures each fact around high-yield phrasing, keeping context intact while hiding the exact answer you need to recall.",
  },
  {
    icon: BookOpen,
    number: "03",
    title: "Review without the clutter",
    text: "Study in a distraction-free blue-and-white interface built for speed, not streaks or confetti.",
  },
];

const exampleCards = [
  {
    topic: "Pulmonology",
    src: pulmonologyCard,
    alt: "Pulmonology: SVC syndrome is most often caused by lung cancer. Card 1 of 5.",
  },
  {
    topic: "Cardiology",
    src: cardiologyCard,
    alt: "Cardiology: Aortic stenosis produces a crescendo-decrescendo systolic murmur. Card 2 of 5.",
  },
  {
    topic: "Pharmacology",
    src: pharmacologyCard,
    alt: "Pharmacology: Loop diuretics block the sodium-potassium-two-chloride cotransporter. Card 3 of 5.",
  },
  {
    topic: "Endocrinology",
    src: endocrinologyCard,
    alt: "Endocrinology: Primary aldosteronism suppresses plasma renin. Card 4 of 5.",
  },
  {
    topic: "Nephrology",
    src: nephrologyCard,
    alt: "Nephrology: Nephrotic syndrome increases thrombosis risk through urinary loss of antithrombin III. Card 5 of 5.",
  },
];

export function WelcomePage() {
  const pageRef = useRef(null);

  useEffect(() => {
    if (!pageRef.current) return undefined;
    return textReveal01(pageRef.current);
  }, []);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    const context = gsap.context(() => {
      gsap.from(".hero-copy, .hero-preview", {
        autoAlpha: 0,
        y: 12,
        duration: 0.5,
        stagger: 0.1,
        ease: "power2.out",
        clearProps: "transform,opacity,visibility",
      });
    }, pageRef);
    return () => context.revert();
  }, []);

  return (
    <main className="welcome-page" ref={pageRef}>
      <header className="welcome-nav">
        <Link className="brand" to="/" aria-label="Cloze home">
          <span className="brand-mark brand-mark--symbol" aria-hidden="true"><Layers3 size={22} /></span><span>Cloze</span>
        </Link>
        <nav className="welcome-links" aria-label="Main navigation">
          <a href="#features">Features</a>
          <a href="#how-it-works">How it works</a>
          <a href="#example-cards">Example Cards</a>
        </nav>
        <div className="welcome-nav-actions">
          <Link className="text-button" to="/sign-in">Log in</Link>
          <Button as={Link} to="/sign-up" size="small">Start free</Button>
        </div>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <p className="hero-kicker">Clinical active recall, simplified</p>
          <h1 data-reveal-01="lines" data-duration="0.8" data-stagger="0.08">Stop losing hours turning lecture notes into flashcards.</h1>
          <p data-reveal-01="words" data-delay="0.1">Paste your PDFs, notes, or clinical vignettes and get exam-ready, USMLE-style cloze deletions in seconds—built so you spend your study block recalling, not formatting.</p>
          <div className="hero-actions">
            <Button as={Link} to="/sign-up" size="large">Create your first deck — free <ArrowRight size={18} aria-hidden="true" /></Button>
            <Button as="a" href="#example-cards" variant="secondary" size="large">See sample deck</Button>
          </div>
          <p className="hero-trust">No credit card required. Export or review directly in your browser.</p>
        </div>

        <ExampleCard />
      </section>

      <section className="cards-showcase" id="example-cards" aria-labelledby="cards-heading">
        <div className="cards-showcase-heading">
          <span className="cards-showcase-badge"><Layers3 size={16} aria-hidden="true" /> Cloze</span>
          <h2 id="cards-heading" data-reveal-01="words" data-scroll>Big ideas. Ready to recall.</h2>
          <p>Clinical facts become focused prompts, with just the key detail hidden.</p>
          <div className="cards-showcase-actions">
            <Button as={Link} to="/sign-up" size="large">Start generating — free</Button>
            <Button as="a" href="#example-card-gallery" variant="secondary" size="large">See examples</Button>
          </div>
        </div>
        <div className="card-gallery" id="example-card-gallery" role="list" aria-label="A collection of example medical cloze cards">
          {exampleCards.map((card, index) => (
            <figure className={`card-gallery-item card-gallery-item--${index + 1}`} key={card.topic} role="listitem">
              <img src={card.src} alt={card.alt} width="960" height="1280" loading="lazy" decoding="async" />
            </figure>
          ))}
        </div>
      </section>

      <section className="problem-section" id="features" aria-labelledby="problem-heading">
        <div className="section-intro">
          <p className="section-eyebrow">Make every study block count</p>
          <h2 id="problem-heading" data-reveal-01="lines" data-scroll>Every hour spent copying notes is an hour lost to active recall.</h2>
        </div>
        <div className="problem-grid">
          {problems.map((problem) => <ProblemCard key={problem.title} {...problem} />)}
        </div>
      </section>

      <section className="welcome-features" id="how-it-works" aria-labelledby="how-heading">
        <div className="section-intro">
          <p className="section-eyebrow">A clearer path from notes to recall</p>
          <h2 id="how-heading" data-reveal-01="lines" data-scroll>How it works</h2>
        </div>
        <div className="feature-grid">
          {steps.map((step) => <StepCard key={step.number} {...step} />)}
        </div>
      </section>

      <section className="welcome-trust" aria-label="Exam preparation">
        <p>Built for medical students preparing for</p>
        <ul>
          <li>Step 1</li>
          <li>Step 2 CK</li>
          <li>Shelf exams</li>
          <li>Clinical rotations</li>
        </ul>
      </section>

      <section className="final-cta">
        <div>
          <p className="section-eyebrow">Start with what you studied today</p>
          <h2 data-reveal-01="lines" data-scroll>Don't carry unreviewed notes into your next block.</h2>
          <p>Turn today's lectures into clean, testable cloze decks in under a minute.</p>
        </div>
        <Button as={Link} to="/sign-up" size="large">Get started with Cloze <ArrowRight size={18} aria-hidden="true" /></Button>
      </section>

      <footer className="welcome-footer">
        <div className="footer-brand">
          <span className="brand-mark brand-mark--symbol" aria-hidden="true"><Layers3 size={20} /></span>
          <span><strong>Cloze</strong><small>— Clinical active recall, simplified.</small></span>
        </div>
        <p className="footer-links">Privacy · Terms · Support</p>
      </footer>
    </main>
  );
}

function ProblemCard({ icon: Icon, title, text }) {
  return (
    <article className="problem-card">
      <span className="problem-icon"><Icon size={19} strokeWidth={1.8} aria-hidden="true" /></span>
      <h3>{title}</h3>
      <p>{text}</p>
    </article>
  );
}

function StepCard({ icon: Icon, number, title, text }) {
  return (
    <article className="feature-card">
      <div className="feature-card-top">
        <span className="feature-icon"><Icon size={18} strokeWidth={1.8} aria-hidden="true" /></span>
        <span className="feature-number">{number}</span>
      </div>
      <h3>{title}</h3>
      <p>{text}</p>
    </article>
  );
}

function ExampleCard() {
  const [answersRevealed, setAnswersRevealed] = useState(false);
  const clozeClass = answersRevealed ? "cloze-blank is-revealed" : "cloze-blank";

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setAnswersRevealed(true);
      return undefined;
    }

    let timeoutId;
    const revealAnswers = () => {
      setAnswersRevealed(true);
      timeoutId = window.setTimeout(coverAnswers, 1500);
    };
    const coverAnswers = () => {
      setAnswersRevealed(false);
      timeoutId = window.setTimeout(revealAnswers, 2000);
    };

    timeoutId = window.setTimeout(revealAnswers, 1800);
    return () => window.clearTimeout(timeoutId);
  }, []);

  return (
    <section className="hero-preview" aria-label="Example cloze card">
      <article className="preview-card">
        <p className="preview-card-context">USMLE-style clinical vignette</p>
        <p className="preview-card-question">
          A 62-year-old man with a 40-pack-year history presents with dull chest pain and facial plethora. On exam, JVD is elevated and non-pulsatile. The most likely diagnosis is{" "}
          <span className={clozeClass} aria-label={answersRevealed ? "SVC" : "blank"}>{answersRevealed ? "[ SVC ]" : "[ ... ]"}</span>
          {" "}syndrome, most commonly caused by{" "}
          <span className={clozeClass} aria-label={answersRevealed ? "small cell lung cancer" : "blank"}>{answersRevealed ? "[ small cell lung cancer ]" : "[ ... ]"}</span>.
        </p>
        <div className="preview-card-footer">
          <span>Recall the syndrome and its common cause</span>
          <span className="auto-reveal-label"><span aria-hidden="true" />Auto-revealing sample</span>
        </div>
      </article>
    </section>
  );
}
