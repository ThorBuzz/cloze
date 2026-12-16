import Link from "next/link";
import { AuthForm } from "@/components/auth-form";

export default function SignInPage() {
  return <main className="auth-page"><section className="auth-panel"><Link className="brand auth-brand" href="/" aria-label="ClozeForge home"><span className="brand-mark"><i /><i /><i /></span><span><strong>ClozeForge</strong><small>MEDICAL STUDY STUDIO</small></span></Link><p className="auth-tagline">Board-style cloze cards from your notes</p><h1>Welcome back</h1><p className="auth-intro">Sign in to continue your study session.</p><AuthForm mode="sign-in" /><p className="auth-switch">New to ClozeForge? <Link href="/sign-up">Create an account</Link></p></section></main>;
}