"use client";

import { startTransition, useEffect, useState, ViewTransition } from "react";
import { addTransitionType } from "react";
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
  const navigate = (href: string, replace = false) => {
    startTransition(() => {
      addTransitionType("overlap");
      if (replace) router.replace(href);
      else router.push(href);
    });
  };
  const signOut = async () => { await authClient.signOut(); navigate("/sign-in", true); };
  const name = session.data?.user.name || session.data?.user.email || "Student";

  useEffect(() => {
    const previousRestoration = history.scrollRestoration;
    history.scrollRestoration = "manual";
    const positionPage = () => {
      const page = document.querySelector<HTMLElement>("[data-overlap-page]");
      if (!page) return;
      page.scrollTo({ top: 0, left: 0, behavior: "instant" });
      page.focus({ preventScroll: true });
      if (!window.location.hash) return;
      let id: string;
      try {
        id = decodeURIComponent(window.location.hash.slice(1));
      } catch {
        return;
      }
      const target = document.getElementById(id);
      if (target && page.contains(target)) target.scrollIntoView({ block: "start", behavior: "instant" });
    };

    positionPage();
    window.addEventListener("popstate", positionPage);
    window.addEventListener("hashchange", positionPage);
    return () => {
      window.removeEventListener("popstate", positionPage);
      window.removeEventListener("hashchange", positionPage);
      history.scrollRestoration = previousRestoration;
    };
  }, [pathname]);

  return <div className="app-shell">
    <aside className="app-sidebar">
      <Link className="app-brand" href="/home" transitionTypes={["overlap"]} aria-label="ClozeForge home"><Logo /></Link>
      <nav className="app-nav" aria-label="Primary navigation">{tabs.map(([label, href, Icon]) => <Link href={href} transitionTypes={["overlap"]} key={label} aria-label={label} title={label} aria-current={pathname === href ? "page" : undefined}><Icon size={19} /><span>{label}</span></Link>)}</nav>
      <div className="app-avatar-wrap"><button className="app-avatar" onClick={() => setMenuOpen((value) => !value)} aria-label="Open account menu">{name.slice(0, 1).toUpperCase()}</button>{menuOpen && <Menu items={[
        { label: "Train AI", onClick: () => navigate("/train") },
        { label: "Settings", onClick: () => navigate("/settings") },
        { label: "How it works", onClick: () => navigate("/home?guide=1") },
        { label: "Sign out", onClick: () => void signOut() },
        { label: "Delete my data", danger: true, onClick: () => navigate("/settings#delete") },
      ]} />}</div>
    </aside>
    <ViewTransition name="overlap-page">
      <main className="app-main" data-overlap-page tabIndex={-1}>
        <ViewTransition name="overlap-header">
          <header className="app-bar" data-overlap-header><strong>{title}</strong><IconButton label="Toggle theme" onClick={toggleTheme}>{dark ? "☀" : "◐"}</IconButton></header>
        </ViewTransition>
        <div className="app-content">{children}</div>
      </main>
    </ViewTransition>
    <nav className="app-tabs" aria-label="Primary navigation">{tabs.map(([label, href, Icon]) => <Link href={href} transitionTypes={["overlap"]} key={label} aria-label={label} aria-current={pathname === href ? "page" : undefined}><Icon size={20} /><span>{label}</span></Link>)}</nav>
  </div>;
}
