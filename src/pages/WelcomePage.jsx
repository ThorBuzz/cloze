import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { gsap } from "gsap";
import { Compass, FileText, Layers3 } from "lucide-react";
import { Button } from "@/components/ui";

export function WelcomePage() {
  const pageRef = useRef(null);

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
        <Link className="brand" to="/">
          <span className="brand-mark">C</span><span>ClozeForge</span>
        </Link>
        <div className="welcome-nav-actions">
          <Link className="text-button" to="/sign-in">Sign in</Link>
          <Button as={Link} to="/sign-up" size="small">Get started</Button>
        </div>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <span className="hero-kicker"><Compass size={15} aria-hidden="true" /> Your next study path</span>
          <h1>Turn notes into<br /><span>review cards.</span></h1>
          <p>Turn your study material into focused cloze cards. Check every draft against its source, then keep the cards you trust.</p>
          <div className="hero-actions">
            <Button as={Link} to="/sign-up" size="large">Create your workspace</Button>
            <Link to="/sign-in" className="hero-secondary">I already have an account</Link>
          </div>
          <p className="hero-trust">Your source stays with you. Review every card before export.</p>
        </div>

        <JourneyPreview />
      </section>

      <section className="welcome-features">
        <div className="welcome-features-heading">
          <h2>One clear path from source to review.</h2>
        </div>
        <div className="feature-grid">
          <Feature icon={FileText} number="01" title="Start with your notes" text="Paste text or bring in a PDF, slides, or a document." tone="yellow" />
          <Feature icon={Compass} number="02" title="Shape focused prompts" text="Set your rules, then inspect every draft against its source." tone="blue" />
          <Feature icon={Layers3} number="03" title="Keep what you trust" text="Refine cards, organize decks, and export accepted notes to Anki." tone="lavender" />
        </div>
      </section>
      <footer className="welcome-footer"><span>ClozeForge</span><span>Study aid only. Check current clinical guidance before relying on it.</span></footer>
    </main>
  );
}

function Feature({ icon: Icon, number, title, text, tone }) {
  return (
    <article className={`feature-card feature-card--${tone}`}>
      <div className="feature-card-top">
        <span className="feature-icon"><Icon size={18} strokeWidth={1.8} aria-hidden="true" /></span>
        <span className="feature-number">{number}</span>
      </div>
      <h3>{title}</h3>
      <p>{text}</p>
    </article>
  );
}

function JourneyPreview() {
  return (
    <div className="hero-preview" aria-label="Illustrated study journey with an example ClozeForge card">
      <svg className="journey-art" viewBox="0 0 620 430" role="img" aria-label="A study path crossing a colorful illustrated landscape">
        <defs>
          <linearGradient id="journey-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#dce9fa" />
            <stop offset="1" stopColor="#f7dfb5" />
          </linearGradient>
        </defs>
        <rect width="620" height="430" rx="24" fill="url(#journey-sky)" />
        <circle cx="510" cy="82" r="38" fill="#f4c95d" />
        <path d="M0 276L95 184l88 76 99-124 118 140 88-96 132 118v132H0z" fill="#7da6c8" />
        <path d="M0 310l118-82 82 55 97-92 112 107 82-61 129 98v95H0z" fill="#667caf" />
        <path d="M0 347c104-60 184-23 264 12 78 34 143 12 356-56v127H0z" fill="#4f668f" />
        <path d="M0 378c97-32 177 20 272 12 96-8 165-76 348-51v91H0z" fill="#93b6a0" />
        <path d="M73 392c75-65 132-70 190-58 59 12 74 44 123 41 64-4 84-53 161-65" fill="none" stroke="#f4ead4" strokeWidth="16" strokeLinecap="round" />
        <path d="M73 392c75-65 132-70 190-58 59 12 74 44 123 41 64-4 84-53 161-65" fill="none" stroke="#252d57" strokeWidth="3" strokeLinecap="round" strokeDasharray="7 11" />
        <g fill="#fffaf0" stroke="#252d57" strokeWidth="3">
          <circle cx="98" cy="130" r="19" />
          <circle cx="124" cy="130" r="25" />
          <circle cx="151" cy="136" r="17" />
        </g>
        <g fill="#fffaf0" stroke="#252d57" strokeWidth="3">
          <circle cx="421" cy="68" r="17" />
          <circle cx="445" cy="70" r="23" />
          <circle cx="469" cy="74" r="15" />
        </g>
      </svg>
      <div className="preview-card">
        <p className="preview-card-context"><span /> Example cloze card</p>
        <p className="preview-card-question">A loud P2 may indicate <mark>pulmonary hypertension</mark>.</p>
        <p className="preview-card-footer">One focused recall prompt</p>
      </div>
      <span className="journey-label journey-label--source">Source</span>
      <span className="journey-label journey-label--review">Review</span>
    </div>
  );
}
