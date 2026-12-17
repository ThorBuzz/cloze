"use client";

import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { Card, Logo } from "@/components/ui";

export function AuthPageShell({ mode }: { mode: "sign-in" | "sign-up" }) {
  return <main className="auth-page"><Card className="auth-card"><Link href="/"><Logo /></Link><h1>{mode === "sign-in" ? "Welcome back" : "Create your account"}</h1><AuthForm mode={mode} /><div className="auth-links">{mode === "sign-in" ? <><Link href="/sign-up">Create account</Link><Link href="/forgot-password">Forgot password</Link></> : <Link href="/sign-in">Sign in</Link>}</div></Card></main>;
}
