"use client";

import { useState } from "react";
import { sendEmailVerification } from "firebase/auth";
import { firebaseAuth } from "@/lib/firebase-client";
import { Card, Button } from "@/components/ui";

export default function VerifyEmailPage() {
  const [status, setStatus] = useState("Check your inbox for a verification link.");
  const resend = async () => {
    if (!firebaseAuth.currentUser) { setStatus("Sign in before requesting another email."); return; }
    await sendEmailVerification(firebaseAuth.currentUser);
    setStatus("Verification email sent.");
  };
  return <main className="auth-page"><Card className="auth-card"><h1>Verify your email</h1><p role="status">{status}</p><Button onClick={() => void resend()}>Resend verification email</Button></Card></main>;
}
