import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { signupEnabled } from "@/lib/auth";

export default function SignUpPage() {
  return <main className="auth-page"><section className="auth-panel"><Link className="brand auth-brand" href="/" aria-label="ClozeForge home"><span className="brand-mark"><i /><i /><i /></span><span><strong>ClozeForge</strong><small>MEDICAL STUDY STUDIO</small></span></Link><p className="auth-tagline">Board-style cloze cards from your notes</p><h1>Create your account</h1>{signupEnabled ? <><p className="auth-intro">Your study library is private to your account.</p><AuthForm mode="sign-up" /><p className="auth-switch">Already have an account? <Link href="/sign-in">Sign in</Link></p></> : <><p className="auth-disabled" role="status">New account sign-up is currently disabled on this server. Contact your administrator for access.</p><p className="auth-switch">Already have an account? <Link href="/sign-in">Sign in</Link></p></>}</section></main>;
}