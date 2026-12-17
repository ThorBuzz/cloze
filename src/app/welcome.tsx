"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { textReveal01 } from "@/lib/text-reveal-01";
import { AvatarStack, Button, Logo } from "@/components/ui";

export function Welcome() {
  const router = useRouter();
  const session = authClient.useSession();
  const [filled, setFilled] = useState(false);
  const welcomeRef = useRef<HTMLElement>(null);
  useEffect(() => { if (!session.isPending && session.data) router.replace("/home"); }, [router, session]);
  useEffect(() => {
    if (!welcomeRef.current) return;
    let cancelled = false;
    void document.fonts.ready.then(() => {
      if (!cancelled) textReveal01(welcomeRef.current!);
    });
    return () => { cancelled = true; };
  }, []);

  return <main ref={welcomeRef} className="welcome">
    <div className="welcome-arc" aria-hidden="true" />
    <div className="welcome-grid" aria-hidden="true" />
    <header className="welcome-nav">
      <Logo />
      <nav aria-label="Public navigation"><a href="#how">How it works</a><a href="#features">Features</a><a href="#safety">Safety</a></nav>
      <div className="welcome-actions"><Button variant="secondary" onClick={() => router.push("/sign-in")}>Sign in</Button><Button onClick={() => router.push("/sign-up")}>Create account</Button></div>
    </header>

    <section className="hero">
      <div className="hero-copy">
        <div className="trust-cue"><AvatarStack items={["A", "J", "M"]} extra={120} label="Over 1k study users" /><span>Over 1k study users</span></div>
        <h1 data-reveal-01="words"><span className="hero-sparkle" aria-hidden="true">✦</span>Turn your notes into <em>board-style cloze cards</em><span className="hero-squiggle" aria-hidden="true">~</span></h1>
        <p data-reveal-01="lines" data-delay="0.12">Build source-backed study cards, review every draft, and export a deck you can trust.</p>
        <div className="hero-actions"><Button onClick={() => router.push("/sign-up")}>Create account</Button><Button variant="secondary" onClick={() => router.push("/sign-in")}>Sign in</Button></div>
      </div>

      <div className="flashcard-stage" aria-label="Cloze card examples">
        <article className="flashcard flashcard-left"><span>MEDICINE</span><p>Falciparum malaria can cause <b>microvascular sequestration</b>.</p></article>
        <article className="flashcard flashcard-center"><span>P1 · BASIC SCIENCE</span><button className={filled ? "filled" : ""} onClick={() => setFilled((value) => !value)}>{filled ? "PfEMP1" : "[answer]"}</button><p>binds endothelial adhesion molecules.</p></article>
        <article className="flashcard flashcard-right"><span>P2 · CLINICAL</span><p>A fever with parasites on a thin film suggests <b>falciparum malaria</b>.</p></article>
      </div>
    </section>

    <section id="how" className="welcome-feature-band"><article><span>01</span><h2>Add your material</h2><p>Paste text or add a document, slides, PDF, or photo.</p></article><article><span>02</span><h2>Check and generate</h2><p>Review the source, then generate grounded cards.</p></article><article><span>03</span><h2>Review and export</h2><p>Accept cards you trust and export to Anki.</p></article></section>
    <section id="features" className="welcome-details"><div><p className="eyebrow">What you can add</p><h2>Text, Word, PDF, slides, and photos.</h2></div><div className="welcome-control-list"><span>Source passages</span><span>Deterministic lint</span><span>Anki export</span></div></section>
    <section id="safety" className="welcome-safety"><p className="eyebrow">You stay in control</p><h2>Every card stays a draft until you accept it.</h2><div className="welcome-safety-grid"><article><strong>Check identifiers</strong><p>Remove patient identifiers before pasting.</p></article><article><strong>Verify guidelines</strong><p>Local-guideline cards are flagged for checking.</p></article><article><strong>Nothing is automatic</strong><p>Nothing is auto-accepted or silently exported.</p></article></div></section>
    <footer className="welcome-footer"><Logo /><p>Built for MDCG Stage 1 · Study aid, not medical advice. Verify against current Ghana STG.</p></footer>
  </main>;
}
