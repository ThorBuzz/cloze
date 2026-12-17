import { NavLink, Link, useNavigate } from "react-router-dom";
import {
  BookOpen,
  FileText,
  GraduationCap,
  House,
  LogOut,
  Settings,
  Sparkles,
} from "lucide-react";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Button, ErrorMessage } from "./ui";

const navigation = [
  { to: "/home", label: "Overview", icon: House },
  { to: "/create", label: "Create cards", icon: Sparkles },
  { to: "/review", label: "Review", icon: FileText },
  { to: "/decks", label: "Decks", icon: BookOpen },
  { to: "/train", label: "AI training", icon: GraduationCap },
  { to: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({ session, title, children }) {
  const [error, setError] = useState("");
  const navigate = useNavigate();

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
        <p className="sidebar-label">Workspace</p>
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
            <Sparkles size={16} aria-hidden="true" /> New cards
          </Link>
        </header>
        <main className="main-content">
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
            <span>{label === "Create cards" ? "Create" : label === "Overview" ? "Home" : label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
