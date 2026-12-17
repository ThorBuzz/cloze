"use client";

import { z } from "zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";

const credentialSchema = z.object({
  name: z.string().trim().min(2, "Enter your name.").optional(),
  email: z.email("Enter a valid email address."),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

export function AuthForm({ mode, disabled = false }: { mode: "sign-in" | "sign-up"; disabled?: boolean }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const signup = mode === "sign-up";

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const formData = new FormData(event.currentTarget);
    const parsed = credentialSchema.safeParse({
      name: signup ? formData.get("name") : undefined,
      email: formData.get("email"),
      password: formData.get("password"),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your details and try again.");
      return;
    }
    setBusy(true);
    try {
      const result = signup
        ? await authClient.signUp.email({ ...parsed.data, name: parsed.data.name! })
        : await authClient.signIn.email({ email: parsed.data.email, password: parsed.data.password });
      if (result.error) {
        setError(result.error.message || (signup ? "Could not create your account." : "Email or password is incorrect."));
        return;
      }
      router.replace("/");
      router.refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unable to sign in right now.");
    } finally {
      setBusy(false);
    }
  }

  async function googleSignIn() {
    setError("");
    setBusy(true);
    try {
      const result = await authClient.signIn.google(signup ? "sign-up" : "sign-in");
      if (result.error) {
        setError(result.error.message || "Could not sign in with Google.");
        return;
      }
      router.replace("/");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return <>
    <form className="auth-form" onSubmit={submit} noValidate>
      {signup && <label>Name<input name="name" autoComplete="name" required disabled={disabled || busy} /></label>}
      <label>Email<input name="email" type="email" autoComplete="email" required disabled={disabled || busy} /></label>
      <label>Password<input name="password" type="password" autoComplete={signup ? "new-password" : "current-password"} required minLength={8} disabled={disabled || busy} /></label>
      {error && <p className="auth-error" role="alert">{error}</p>}
      <button className="btn btn-primary" type="submit" disabled={disabled || busy}>{busy ? "Please wait…" : signup ? "Create account" : "Sign in"}</button>
    </form>
    <div className="auth-divider"><span>or</span></div>
    <button className="auth-google" type="button" disabled={disabled || busy} onClick={() => void googleSignIn()}>
      <svg className="google-mark" viewBox="0 0 18 18" aria-hidden="true">
        <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.26-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.91c1.7-1.57 2.69-3.88 2.69-6.62Z"/>
        <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.91-2.26c-.81.54-1.84.86-3.05.86-2.34 0-4.33-1.58-5.04-3.71H.96v2.33A9 9 0 0 0 9 18Z"/>
        <path fill="#FBBC05" d="M3.96 10.71A5.41 5.41 0 0 1 3.67 9c0-.59.1-1.17.29-1.71V4.96H.96A9 9 0 0 0 0 9c0 1.45.35 2.82.96 4.04l3-2.33Z"/>
        <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A8.65 8.65 0 0 0 9 0 9 9 0 0 0 .96 4.96l3 2.33C4.67 5.16 6.66 3.58 9 3.58Z"/>
      </svg>
      <span>{busy ? "Please wait…" : signup ? "Continue with Google" : "Sign in with Google"}</span>
    </button>
  </>;
}