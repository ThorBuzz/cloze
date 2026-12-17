import { Link } from "react-router-dom";
import {
  ArrowRight,
  Check,
  FileText,
  Layers3,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui";

export function WelcomePage() {
  return (
    <main className="welcome-page">
      <header className="welcome-nav">
        <Link className="brand" to="/">
          <span className="brand-mark">C</span><span>ClozeForge</span>
        </Link>
        <div className="welcome-nav-actions">
          <Link className="text-button" to="/sign-in">Sign in</Link>
          <Button as={Link} to="/sign-up" size="small">Get started <ArrowRight size={15} /></Button>
        </div>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <span className="hero-kicker"><Sparkles size={14} /> Thoughtful study, made simpler</span>
          <h1>Better cards.<br /><em>Clearer thinking.</em></h1>
          <p>Turn trusted notes into focused cloze cards, review each draft with care, and keep everything organized in one calm workspace.</p>
          <div className="hero-actions">
            <Button as={Link} to="/sign-up" size="large">Create your workspace <ArrowRight size={17} /></Button>
            <Link to="/sign-in" className="hero-secondary">I already have an account</Link>
          </div>
          <div className="hero-trust"><ShieldCheck size={16} /><span>Your sources remain yours. Review every card before export.</span></div>
        </div>

        <div className="hero-preview" aria-label="Example ClozeForge card">
          <div className="preview-window-bar"><span /><span /><span /><small>Card preview</small></div>
          <div className="preview-card">
            <div className="preview-card-head"><span>CLINICAL REASONING</span><span>01 / 03</span></div>
            <p>A patient with progressive dyspnoea and a loud P2 may have {previewPlaceholder} pulmonary hypertension.</p>
            <div className="preview-answer"><Check size={14} /><span>the clinical pivot stays visible</span></div>
            <div className="preview-card-footer"><span>Source-backed</span><span>Ready to review</span></div>
          </div>
          <div className="preview-floating"><Sparkles size={15} /><span>Draft generated<br /><strong>3 focused cards</strong></span></div>
        </div>
      </section>

      <section className="welcome-features">
        <div className="welcome-features-heading">
          <p className="eyebrow">A better study loop</p>
          <h2>From source to review, without the clutter.</h2>
        </div>
        <div className="feature-grid">
          <Feature icon={FileText} title="Bring your own sources" text="Paste notes or extract text from PDFs, slides, documents, and images." />
          <Feature icon={Sparkles} title="Generate with purpose" text="Use personal rules and gold examples to guide focused, useful drafts." />
          <Feature icon={Layers3} title="Review, refine, export" text="Check every card, organize decks, and export accepted notes for Anki." />
        </div>
      </section>
      <footer className="welcome-footer"><span>ClozeForge</span><span>Study aid only · Verify current clinical guidance before relying on it.</span></footer>
    </main>
  );
}

function Feature({ icon: Icon, title, text }) {
  return (
    <article className="feature-card">
      <span className="feature-icon"><Icon size={18} /></span>
      <h3>{title}</h3>
      <p>{text}</p>
    </article>
  );
}

const previewPlaceholder = "{{c1::a sign of}}";
