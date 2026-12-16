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
      <span className="google-mark" aria-hidden="true">G</span>
      <span>{busy ? "Please wait…" : signup ? "Continue with Google" : "Sign in with Google"}</span>
    </button>
  </>;
}