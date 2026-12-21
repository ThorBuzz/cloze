import { useEffect, useRef, useState } from "react";
import { NavLink, Link, useLocation, useNavigate } from "react-router-dom";
import { gsap } from "gsap";
import {
  BookOpen,
  FileText,
  GraduationCap,
  House,
  LogOut,
  Plus,
  Settings,
} from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { Button, ErrorMessage } from "./ui";

const navigation = [
  { to: "/home", label: "Overview", icon: House },
  { to: "/create", label: "Add material", icon: Plus },
  { to: "/review", label: "Review", icon: FileText },
  { to: "/decks", label: "Decks", icon: BookOpen },
  { to: "/train", label: "AI training", icon: GraduationCap },
  { to: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({ session, title, children }) {
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const contentRef = useRef(null);

  useEffect(() => {
    if (
      document.documentElement.classList.contains("reduce-motion")
      || window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) return undefined;

    const context = gsap.context(() => {
      const header = contentRef.current?.querySelector(".page-header");
      const lead = contentRef.current?.querySelector(
        ".welcome-strip, .creation-steps, .review-progress, .filter-tabs, .dashboard-grid, .creation-panel, .decks-grid, .folder-grid, .deck-detail-grid, .settings-layout, .training-layout",
      );
      const targets = [header, lead].filter(Boolean);
      if (targets.length) {
        gsap.from(targets, {
          autoAlpha: 0,
          y: 8,
          duration: 0.35,
          stagger: 0.06,
          ease: "power2.out",
          clearProps: "transform,opacity,visibility",
        });
      }
    }, contentRef);

    return () => context.revert();
  }, [pathname]);

  async function handleSignOut() {
    setError("");
    try {
      await authClient.signOut();
      navigate("/sign-in", { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign out.");
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link className="brand" to="/home" aria-label="ClozeForge home">
          <span className="brand-mark">C</span>
          <span>ClozeForge</span>
        </Link>
        <nav className="sidebar-nav" aria-label="Main navigation">
          {navigation.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) => `nav-link${isActive ? " is-active" : ""}`}
            >
              <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="user-summary">
            <span className="avatar">{(session?.user?.name || session?.user?.email || "C")[0].toUpperCase()}</span>
            <span className="user-summary-text">
              <strong>{session?.user?.name || "Your account"}</strong>
              <small>{session?.user?.email}</small>
            </span>
          </div>
          <Button variant="ghost" size="small" className="signout-button" onClick={handleSignOut}>
            <LogOut size={16} aria-hidden="true" /> Sign out
          </Button>
        </div>
      </aside>

      <div className="app-content">
        <header className="topbar">
          <div className="topbar-title">{title}</div>
          <Link to="/create" className="topbar-create">
            <Plus size={16} aria-hidden="true" /> New study session
          </Link>
        </header>
        <main className="main-content" ref={contentRef}>
          <ErrorMessage>{error}</ErrorMessage>
          {children}
        </main>
      </div>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        {navigation.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) => `mobile-nav-link${isActive ? " is-active" : ""}`}
            aria-label={label}
          >
            <Icon size={19} aria-hidden="true" />
            <span>{label === "Add material" ? "Create" : label === "Overview" ? "Home" : label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
