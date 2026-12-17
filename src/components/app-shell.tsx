"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { Logo, IconButton, Menu } from "@/components/ui";
import { Blocks, FilePlus2, GraduationCap, Library } from "lucide-react";

const tabs = [
  ["Home", "/home", Blocks],
  ["Create", "/create", FilePlus2],
  ["Review", "/review", GraduationCap],
  ["Decks", "/decks", Library],
] as const;

export function AppShell({ children, title }: { children: React.ReactNode; title: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const session = authClient.useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const [dark, setDark] = useState(false);
  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.dataset.theme = next ? "dark" : "light";
  };
  const signOut = async () => { await authClient.signOut(); router.replace("/sign-in"); };
  const name = session.data?.user.name || session.data?.user.email || "Student";

  return <div className="app-shell">
    <aside className="app-sidebar">
      <Link className="app-brand" href="/home" aria-label="ClozeForge home"><Logo /></Link>
      <nav className="app-nav" aria-label="Primary navigation">{tabs.map(([label, href, Icon]) => <Link href={href} key={label} aria-label={label} title={label} aria-current={pathname === href ? "page" : undefined}><Icon size={19} /><span>{label}</span></Link>)}</nav>
      <div className="app-avatar-wrap"><button className="app-avatar" onClick={() => setMenuOpen((value) => !value)} aria-label="Open account menu">{name.slice(0, 1).toUpperCase()}</button>{menuOpen && <Menu items={[
        { label: "Train AI", onClick: () => router.push("/train") },
        { label: "Settings", onClick: () => router.push("/settings") },
        { label: "How it works", onClick: () => router.push("/home?guide=1") },
        { label: "Sign out", onClick: () => void signOut() },
        { label: "Delete my data", danger: true, onClick: () => router.push("/settings#delete") },
      ]} />}</div>
    </aside>
    <main className="app-main">
      <header className="app-bar"><strong>{title}</strong><IconButton label="Toggle theme" onClick={toggleTheme}>{dark ? "☀" : "◐"}</IconButton></header>
      <div className="app-content">{children}</div>
    </main>
    <nav className="app-tabs" aria-label="Primary navigation">{tabs.map(([label, href, Icon]) => <Link href={href} key={label} aria-label={label} aria-current={pathname === href ? "page" : undefined}><Icon size={20} /><span>{label}</span></Link>)}</nav>
  </div>;
}
