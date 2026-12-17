"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Button, Logo } from "@/components/ui";

export function Welcome() {
  const router = useRouter();
  const session = authClient.useSession();
  const [filled, setFilled] = useState(false);
  useEffect(() => { if (!session.isPending && session.data) router.replace("/home"); }, [router, session]);

  return <main className="welcome"><div className="welcome-inner">
    <header className="welcome-nav"><Logo /><div className="welcome-actions"><Button variant="secondary" onClick={() => router.push("/sign-in")}>Sign in</Button><Button onClick={() => router.push("/sign-up")}>Create account</Button></div></header>
    <section className="hero"><div><h1>Board-style cloze cards from your notes</h1><p>Turn your notes into board-style cloze cards</p><div className="welcome-actions" style={{ justifyContent: "center" }}><Button onClick={() => router.push("/sign-up")}>Create account</Button><Button variant="secondary" onClick={() => router.push("/sign-in")}>Sign in</Button></div></div></section>
    <section className="demo-card" aria-label="Cloze example"><small>Try it</small><p className="demo-sentence">A blood film is used to identify <button className={filled ? "filled" : ""} onClick={() => setFilled((value) => !value)}>{filled ? "malaria parasites" : "[blank]"}</button>.</p></section>
    <section className="feature-grid"><article><h2>1. Add your material</h2><p>Paste text or add a document, slides, PDF, or photo.</p></article><article><h2>2. Check and generate</h2><p>Review the source, then generate grounded cards.</p></article><article><h2>3. Review and export</h2><p>Accept cards you trust and export your selected Anki deck.</p></article></section>
    <section><h2>What you can add</h2><p>Text, Word, PDF, slides, and photos.</p></section>
    <section className="feature-grid"><article><h2>You stay in control</h2><p>Every card is a draft you review. Nothing is auto-accepted.</p></article><article><h2>Check local guidelines</h2><p>Cards linked to local-guideline claims are flagged for checking.</p></article><article><h2>Protect identifiers</h2><p>Remove patient identifiers before pasting or uploading.</p></article></section>
    <section><h2>Built for MDCG Stage 1</h2></section>
    <footer className="welcome-footer">Study aid, not medical advice. Verify against current Ghana STG.</footer>
  </div></main>;
}
