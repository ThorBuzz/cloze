import { useEffect, useRef, useState } from "react";
import { NavLink, Link, useLocation, useNavigate } from "react-router-dom";
import { gsap } from "gsap";
import {
  ChevronDown,
  BookOpen,
  FileText,
  GraduationCap,
  House,
  LogOut,
  Play,
  Plus,
  Settings,
  UserRound,
} from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { api } from "@/components/api";
import { Button, ErrorMessage } from "./ui";

const navigation = [
  { to: "/home", label: "Overview", icon: House },
  { to: "/create", label: "Add material", icon: Plus },
  { to: "/practice", label: "Practice", icon: Play },
  { to: "/review", label: "Review", icon: FileText },
  { to: "/decks", label: "Decks", icon: BookOpen },
  { to: "/train", label: "AI training", icon: GraduationCap },
];

export function AppShell({ session, title, children }) {
  const [error, setError] = useState("");
  const [profile, setProfile] = useState({ displayName: session?.user?.name || "", avatar: null });
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const contentRef = useRef(null);
  const accountMenuRef = useRef(null);
  const accountMenuButtonRef = useRef(null);

  useEffect(() => {
    let active = true;
    api("/api/profile")
      .then((nextProfile) => {
        if (active) setProfile(nextProfile);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load your profile.");
      });
    return () => { active = false; };
  }, [session?.user?.id]);

  useEffect(() => {
    function updateProfile(event) {
      setProfile(event.detail);
    }
    window.addEventListener("clozeforge:profile-updated", updateProfile);
    return () => window.removeEventListener("clozeforge:profile-updated", updateProfile);
  }, []);

  useEffect(() => {
    if (!accountMenuOpen) return undefined;
    function handlePointerDown(event) {
      if (!accountMenuRef.current?.contains(event.target)) setAccountMenuOpen(false);
    }
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setAccountMenuOpen(false);
        accountMenuButtonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [accountMenuOpen]);

  useEffect(() => {
    if (
      document.documentElement.classList.contains("reduce-motion")
      || window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) return undefined;

    const context = gsap.context(() => {
      const header = contentRef.current?.querySelector(".page-header");
      const lead = contentRef.current?.querySelector(
        ".welcome-strip, .creation-steps, .review-progress, .filter-tabs, .dashboard-grid, .creation-panel, .decks-grid, .folder-grid, .deck-detail-grid, .settings-layout, .profile-layout, .training-layout",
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
    setAccountMenuOpen(false);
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
            <span className="avatar">
              {profile.avatar ? <img src={profile.avatar} alt="" /> : (profile.displayName || session?.user?.email || "C")[0].toUpperCase()}
            </span>
            <span className="user-summary-text">
              <strong>{profile.displayName || "Your account"}</strong>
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
          <div className="topbar-actions">
            <Link to="/create" className="topbar-create" aria-label="Start a new study session">
              <Plus size={16} aria-hidden="true" /><span>New study session</span>
            </Link>
            <div className="account-menu" ref={accountMenuRef}>
              <button
                ref={accountMenuButtonRef}
                className="account-trigger"
                type="button"
                aria-label={`Account menu${profile.displayName ? ` for ${profile.displayName}` : ""}`}
                aria-haspopup="menu"
                aria-expanded={accountMenuOpen}
                aria-controls="account-menu-panel"
                onClick={() => setAccountMenuOpen((open) => !open)}
              >
                <span className="avatar">
                  {profile.avatar ? <img src={profile.avatar} alt="" /> : (profile.displayName || session?.user?.email || "C")[0].toUpperCase()}
                </span>
                <span className="account-trigger-name">{profile.displayName || "Account"}</span>
                <ChevronDown size={15} aria-hidden="true" />
              </button>
              {accountMenuOpen && (
                <div className="account-menu-panel" id="account-menu-panel" role="menu" aria-label="Account">
                  <div className="account-menu-heading">
                    <strong>{profile.displayName || "Your account"}</strong>
                    <small>{session?.user?.email}</small>
                  </div>
                  <Link to="/profile" role="menuitem" onClick={() => setAccountMenuOpen(false)}>
                    <UserRound size={16} aria-hidden="true" /> Profile
                  </Link>
                  <Link to="/settings" role="menuitem" onClick={() => setAccountMenuOpen(false)}>
                    <Settings size={16} aria-hidden="true" /> Preferences
                  </Link>
                  <button type="button" role="menuitem" onClick={handleSignOut}>
                    <LogOut size={16} aria-hidden="true" /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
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
