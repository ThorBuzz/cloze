import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { gsap } from "gsap";
import { ArrowLeft, ArrowRight, BookOpen, Check, CheckCircle2, Mail, Sparkles } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { Button, ErrorMessage, Field } from "@/components/ui";

function AuthFrame({ eyebrow, title, description, children, footer }) {
  const layoutRef = useRef(null);

  useEffect(() => {
    const motion = gsap.matchMedia();
    motion.add("(prefers-reduced-motion: no-preference)", () => {
      const context = gsap.context(() => {
        gsap.timeline({ defaults: { ease: "power3.out" } })
          .from(".auth-topline", { autoAlpha: 0, y: -10, duration: 0.4 })
          .from(".auth-showcase", { autoAlpha: 0, y: 18, duration: 0.55 }, "-=0.16")
          .from(".auth-card", { autoAlpha: 0, y: 16, duration: 0.5 }, "-=0.28")
          .from(".auth-study-card", { autoAlpha: 0, y: 12, duration: 0.4 }, "-=0.25");
      }, layoutRef);
      return () => context.revert();
    });
    return () => motion.revert();
  }, []);

  return (
    <main className="auth-page">
      <div className="auth-layout" ref={layoutRef}>
        <div className="auth-main">
          <div className="auth-topline">
            <Link className="brand" to="/">
              <span className="brand-mark">C</span><span>ClozeForge</span>
            </Link>
            <span className="auth-promise">Built for focused study</span>
          </div>
          <section className="auth-card">
            <div className="auth-heading">
              <span className="auth-icon"><Sparkles size={18} aria-hidden="true" /></span>
              <p className="eyebrow">{eyebrow}</p>
              <h1>{title}</h1>
              <p>{description}</p>
            </div>
            {children}
            {footer && <div className="auth-footer">{footer}</div>}
          </section>
          <p className="auth-privacy">Your learning materials stay in your account.</p>
        </div>
        <aside className="auth-showcase" aria-label="ClozeForge study preview">
          <div className="auth-showcase-top">
            <span className="auth-showcase-label"><span className="auth-status-dot" /> SOURCE-LED STUDY</span>
            <span className="auth-showcase-index">01 <span>/ 04</span></span>
          </div>
          <div className="auth-showcase-copy">
            <p className="auth-showcase-eyebrow">MADE FOR ACTIVE RECALL</p>
            <h2>Make your notes{" "}<br />work harder.</h2>
            <p>Turn trusted material into focused cloze cards, then make every review count.</p>
          </div>
          <div className="auth-study-card">
            <div className="auth-study-card-top">
              <span className="auth-study-tag">STUDY SAMPLE</span>
              <span className="auth-study-count">08 <span>/ 24</span></span>
            </div>
            <p className="auth-study-prompt">A strong cloze card tests</p>
            <p className="auth-study-answer"><mark>one clear idea at a time</mark>.</p>
            <div className="auth-study-card-bottom">
              <span className="auth-study-status"><Check size={14} aria-hidden="true" /> Ready to review</span>
              <span className="auth-study-progress" aria-hidden="true"><i /></span>
            </div>
          </div>
          <div className="auth-showcase-bottom">
            <span>Built for MDCG Stage 1</span>
            <span><BookOpen size={15} aria-hidden="true" /> Source-backed cards</span>
          </div>
        </aside>
      </div>
    </main>
  );
}

export function SignInPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const destination = location.state?.from || "/home";

  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const result = await authClient.signIn.email({ email, password });
    setBusy(false);
    if (result.error) setError(result.error.message);
    else navigate(destination, { replace: true });
  }

  async function signInWithGoogle() {
    setError("");
    setBusy(true);
    const result = await authClient.signIn.google();
    setBusy(false);
    if (result.error) setError(result.error.message);
    else navigate(destination, { replace: true });
  }

  return (
    <AuthFrame
      eyebrow="Welcome back"
      title="Sign in to your workspace"
      description="Sign-in lasts for this browser tab. Close it and you’ll need to sign in again next time."
      footer={<>New to ClozeForge? <Link to="/sign-up">Create an account <ArrowRight size={14} /></Link></>}
    >
      <ErrorMessage>{error}</ErrorMessage>
      <Button className="google-button" variant="secondary" onClick={signInWithGoogle} loading={busy} type="button">
        <GoogleMark /> Continue with Google
      </Button>
      <div className="auth-divider"><span>or use email</span></div>
      <form className="auth-form" onSubmit={submit}>
        <Field label="Email address" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
        <Field label="Password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
        <div className="form-meta"><Link to="/forgot-password">Forgot password?</Link></div>
        <Button type="submit" className="full-width" loading={busy}>Sign in <ArrowRight size={16} /></Button>
      </form>
    </AuthFrame>
  );
}

export function SignUpPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const result = await authClient.signUp.email({ name, email, password });
    setBusy(false);
    if (result.error) setError(result.error.message);
    else navigate("/verify-email", { replace: true });
  }

  return (
    <AuthFrame
      eyebrow="Get started"
      title="A calmer way to study"
      description="Create an account to save your cards, decks, and AI preferences."
      footer={<>Already have an account? <Link to="/sign-in">Sign in <ArrowRight size={14} /></Link></>}
    >
      <ErrorMessage>{error}</ErrorMessage>
      <form className="auth-form" onSubmit={submit}>
        <Field label="Your name" autoComplete="name" required value={name} onChange={(event) => setName(event.target.value)} />
        <Field label="Email address" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
        <Field label="Password" type="password" autoComplete="new-password" minLength={6} required hint="Use at least 6 characters." value={password} onChange={(event) => setPassword(event.target.value)} />
        <Button type="submit" className="full-width" loading={busy}>Create account <ArrowRight size={16} /></Button>
      </form>
    </AuthFrame>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const result = await authClient.resetPassword({ email });
    setBusy(false);
    if (result.error) setError(result.error.message);
    else setSent(true);
  }

  return (
    <AuthFrame
      eyebrow="Account recovery"
      title={sent ? "Check your inbox" : "Reset your password"}
      description={sent ? "If an account exists for this address, Firebase has sent a password reset link." : "Enter the email address linked to your ClozeForge account."}
      footer={<Link to="/sign-in"><ArrowLeft size={14} /> Back to sign in</Link>}
    >
      {sent ? (
        <div className="success-panel"><CheckCircle2 size={20} /><span>Password reset instructions have been sent.</span></div>
      ) : (
        <form className="auth-form" onSubmit={submit}>
          <ErrorMessage>{error}</ErrorMessage>
          <Field label="Email address" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
          <Button type="submit" className="full-width" loading={busy}><Mail size={16} /> Send reset link</Button>
        </form>
      )}
    </AuthFrame>
  );
}

export function VerifyEmailPage({ session }) {
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function sendAgain() {
    setError("");
    setNotice("");
    setBusy(true);
    const result = await authClient.sendVerificationEmail();
    setBusy(false);
    if (result.error) setError(result.error.message);
    else setNotice("A fresh verification link is on its way.");
  }

  return (
    <AuthFrame
      eyebrow="One last step"
      title="Verify your email"
      description={`We’ll use ${session?.user?.email || "your email"} for important account updates.`}
      footer={<Link to="/home">Continue to your workspace <ArrowRight size={14} /></Link>}
    >
      <ErrorMessage>{error}</ErrorMessage>
      {notice && <div className="success-panel"><CheckCircle2 size={20} /><span>{notice}</span></div>}
      <Button className="full-width" variant="secondary" loading={busy} onClick={sendAgain}><Mail size={16} /> Send verification email</Button>
      <p className="auth-note">You can continue studying while you verify your address.</p>
    </AuthFrame>
  );
}

function GoogleMark() {
  return (
    <svg className="google-mark" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" transform="translate(0 5)" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.14-3.09-.4-4.55H24v9.02h12.87a11 11 0 0 1-4.77 7.22l7.71 5.98c4.5-4.16 7.17-10.29 7.17-17.67Z" />
      <path fill="#FBBC05" d="M10.53 28.59a14.4 14.4 0 0 1 0-9.18l-7.98-6.19a23.9 23.9 0 0 0 0 21.56l7.98-6.19Z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.78l-7.71-5.98c-2.13 1.43-4.88 2.28-8.19 2.28-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" />
    </svg>
  );
}
