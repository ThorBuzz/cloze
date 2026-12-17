import { AuthGate } from "@/components/auth-gate";
import { AppShell } from "@/components/app-shell";

export function SignedInShell({ title, children }: { title: string; children: React.ReactNode }) {
  return <AuthGate><AppShell title={title}>{children}</AppShell></AuthGate>;
}
