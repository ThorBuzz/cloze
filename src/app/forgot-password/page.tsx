import Link from "next/link";
import { Card } from "@/components/ui";

export default function ForgotPasswordPage() {
  return <main className="auth-page"><Card className="auth-card"><h1>Password reset</h1><p role="status">Not available yet.</p><Link href="/sign-in">Back to sign in</Link></Card></main>;
}
