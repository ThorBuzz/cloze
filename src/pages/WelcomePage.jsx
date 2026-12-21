import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { gsap } from "gsap";
import { ArrowRight, BookOpen, Clock3, FileText, Layers3 } from "lucide-react";
import { Button } from "@/components/ui";
import { textReveal01 } from "@/lib/text-reveal-01";
import pulmonologyCard from "@/components/ui/card-pulmonology.webp";
import cardiologyCard from "@/components/ui/card-cardiology.webp";
import pharmacologyCard from "@/components/ui/card-pharmacology.webp";
import endocrinologyCard from "@/components/ui/card-endocrinology.webp";
import nephrologyCard from "@/components/ui/card-nephrology.webp";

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

export function WelcomePage({ session }) {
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
          <a href="#example-cards">Example cards</a>
        </nav>
        <div className="welcome-nav-actions">
          {session ? (
            <>
              <Link className="text-button" to="/home">Open workspace</Link>
              <Button as={Link} to="/create" size="small">New study session</Button>
            </>
          ) : (
            <>
              <Link className="text-button" to="/sign-in">Log in</Link>
              <Button as={Link} to="/sign-up" size="small">Start free</Button>
            </>
          )}
        </div>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <p className="hero-kicker">One source. A clearer way to study.</p>
          <h1 data-reveal-01="lines" data-duration="0.8" data-stagger="0.08">Turn lecture notes into a study session that sticks.</h1>
          <p data-reveal-01="words" data-delay="0.1">Upload your material and get a focused refresher, a guided run-through, and ways to test yourself—all built around the source you trust.</p>
          <div className="hero-actions">
            <Button as={Link} to={session ? "/create" : "/sign-up"} size="large">
              {session ? "Create your study session" : "Build your first study session — free"} <ArrowRight size={18} aria-hidden="true" />
            </Button>
            <Button as="a" href="#example-cards" variant="secondary" size="large">See example cards</Button>
          </div>
          <p className="hero-trust">No credit card required. Start from notes, slides, or a clinical vignette.</p>
        </div>

        <StudySessionPreview />
      </section>

      <section className="cards-showcase" id="example-cards" aria-labelledby="cards-heading">
        <div className="cards-showcase-heading">
          <span className="cards-showcase-badge"><Layers3 size={16} aria-hidden="true" /> One study mode</span>
          <h2 id="cards-heading" data-reveal-01="words" data-scroll>Ready to recall? Make cards from your material.</h2>
          <p>Keep cloze cards as a focused way to practice—not another thing to format by hand.</p>
          <div className="cards-showcase-actions">
            <Button as={Link} to={session ? "/home" : "/sign-up"} size="large">
              {session ? "Open your workspace" : "Start studying — free"}
            </Button>
            <Button as="a" href="#example-card-gallery" variant="secondary" size="large">Browse card examples</Button>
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
          <h2 data-reveal-01="lines" data-scroll>Your notes can do more than sit in a folder.</h2>
          <p>Build a focused study session from today’s material, then choose how you want to review it.</p>
        </div>
        <Button as={Link} to={session ? "/create" : "/sign-up"} size="large">
          Create your study session <ArrowRight size={18} aria-hidden="true" />
        </Button>
      </section>

      <footer className="welcome-footer">
        <div className="footer-brand">
          <span className="brand-mark brand-mark--symbol" aria-hidden="true"><Layers3 size={20} /></span>
          <span><strong>Cloze</strong><small>— A clearer way to study.</small></span>
        </div>
        <p className="footer-links">Privacy · Terms · Support</p>
      </footer>
    </main>
  );
}

function StudySessionPreview() {
  return (
    <section className="hero-preview" aria-label="Example study session made from a lecture">
      <article className="study-session-card">
        <div className="study-session-topline">
          <span className="study-session-mark"><BookOpen size={16} aria-hidden="true" /> STUDY SESSION</span>
          <span className="study-session-source"><FileText size={14} aria-hidden="true" /> Pulmonology lecture</span>
        </div>
        <h2>Superior vena cava syndrome</h2>
        <div className="study-session-meta">
          <span>QUICK REFRESHER</span>
          <span><Clock3 size={14} aria-hidden="true" /> 5 min</span>
        </div>
        <p className="study-session-summary">Think of impaired venous return from the head, neck, and upper extremities. The pattern of swelling and venous distention helps point to the obstruction.</p>
        <ul className="study-session-takeaways">
          <li><span aria-hidden="true" /> Facial and upper-extremity edema are common clues.</li>
          <li><span aria-hidden="true" /> JVD is typically elevated and non-pulsatile.</li>
        </ul>
        <ExampleCard />
        <div className="study-session-source-note"><FileText size={13} aria-hidden="true" /> Takeaways stay connected to your source</div>
      </article>
    </section>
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
    <div className="preview-card">
        <p className="preview-card-context">CHECK YOUR RECALL</p>
        <p className="preview-card-question">
          A 62-year-old man with a 40-pack-year history presents with dull chest pain and facial plethora. On exam, JVD is elevated and non-pulsatile. The most likely diagnosis is{" "}
          <span className={clozeClass} aria-label={answersRevealed ? "SVC" : "blank"}>{answersRevealed ? "[ SVC ]" : "[ ... ]"}</span>
          {" "}syndrome, most commonly caused by{" "}
          <span className={clozeClass} aria-label={answersRevealed ? "small cell lung cancer" : "blank"}>{answersRevealed ? "[ small cell lung cancer ]" : "[ ... ]"}</span>.
        </p>
        <div className="preview-card-footer">
          <span>Optional cloze practice</span>
          <span className="auto-reveal-label"><span aria-hidden="true" />Answer preview</span>
        </div>
    </div>
  );
}
