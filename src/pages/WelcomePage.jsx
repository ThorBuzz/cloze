import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { gsap } from "gsap";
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
          <h1>Turn notes into<br />review cards.</h1>
          <p>Turn your study material into focused cloze cards. Check every draft against its source, then keep the cards you trust.</p>
          <div className="hero-actions">
            <Button as={Link} to="/sign-up" size="large">Create your workspace</Button>
            <Link to="/sign-in" className="hero-secondary">I already have an account</Link>
          </div>
          <p className="hero-trust">Your source stays with you. Review every card before export.</p>
        </div>

        <div className="hero-preview" aria-label="Example ClozeForge card">
          <div className="preview-card">
            <p className="preview-card-context">Example cloze card</p>
            <p className="preview-card-question">A loud P2 in a patient with progressive dyspnoea may indicate <mark>pulmonary hypertension</mark>.</p>
            <p className="preview-card-footer">One focused recall prompt</p>
          </div>
        </div>
      </section>

      <section className="welcome-features">
        <div className="welcome-features-heading">
          <h2>One clear path from source to review.</h2>
        </div>
        <div className="feature-grid">
          <Feature title="Start with your notes" text="Paste text or bring in a PDF, slides, or a document." />
          <Feature title="Shape focused prompts" text="Set your rules, then inspect every draft against its source." />
          <Feature title="Keep what you trust" text="Refine cards, organize decks, and export accepted notes to Anki." />
        </div>
      </section>
      <footer className="welcome-footer"><span>ClozeForge</span><span>Study aid only. Check current clinical guidance before relying on it.</span></footer>
    </main>
  );
}

function Feature({ title, text }) {
  return (
    <article className="feature-card">
      <h3>{title}</h3>
      <p>{text}</p>
    </article>
  );
}
