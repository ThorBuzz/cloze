"use client";

import Link from "next/link";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

const cn = (...values: Array<string | false | null | undefined>) => values.filter(Boolean).join(" ");

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "accent" | "danger" };
export function Button({ variant = "primary", className, ...props }: ButtonProps) {
  return <button className={cn("cf-button", `cf-button-${variant}`, className)} {...props} />;
}
export function IconButton({ children, label, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button aria-label={label} title={label} className={cn("cf-icon-button", className)} {...props}>{children}</button>;
}
export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) { return <input className={cn("cf-input", className)} {...props} />; }
export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) { return <textarea className={cn("cf-textarea", className)} {...props} />; }
export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) { return <select className={cn("cf-select", className)} {...props} />; }
export function Switch({ checked, onCheckedChange, label }: { checked: boolean; onCheckedChange: (value: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-label={label} aria-checked={checked} onClick={() => onCheckedChange(!checked)} className={cn("cf-switch", checked && "cf-switch-on")}><span /></button>;
}
export function Tabs({ items, value, onChange }: { items: Array<{ id: string; label: string }>; value: string; onChange: (id: string) => void }) {
  return <div className="cf-tabs" role="tablist">{items.map((item) => <button key={item.id} role="tab" aria-selected={value === item.id} className={value === item.id ? "active" : ""} onClick={() => onChange(item.id)}>{item.label}</button>)}</div>;
}
export function Chip({ children, tone = "neutral", active = false }: { children: ReactNode; tone?: "neutral" | "success" | "warning" | "danger"; active?: boolean }) { return <span className={cn("cf-chip", `cf-chip-${tone}`, active && "active")}>{children}</span>; }
export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "success" | "warning" | "danger" }) { return <span className={cn("cf-badge", `cf-badge-${tone}`)}>{children}</span>; }
export function Card({ children, className }: { children: ReactNode; className?: string }) { return <section className={cn("cf-card", className)}>{children}</section>; }
export function Stat({ label, value, href }: { label: string; value: number | string; href?: string }) {
  const content = <><strong>{value}</strong><span>{label}</span></>;
  return href ? <Link className="cf-stat" href={href} transitionTypes={["overlap"]}>{content}</Link> : <div className="cf-stat">{content}</div>;
}
export function DeckTile({ name, description, drafts, accepted, lastUpdated, href, progress }: { name: string; description?: string; drafts: number; accepted: number; lastUpdated?: string; href: string; progress?: number }) {
  return (
    <Link className="cf-deck-tile" href={href} transitionTypes={["overlap"]}>
      <strong>{name}</strong>
      {description && <p>{description}</p>}
      {progress !== undefined && <ProgressBar value={progress} label={`${name} progress`} />}
      <div className="cf-deck-meta"><span>{drafts} drafts</span><span>{accepted} accepted</span></div>
      {lastUpdated && <small>{lastUpdated}</small>}
    </Link>
  );
}
export function AvatarStack({ items, extra, label }: { items: string[]; extra?: number; label?: string }) {
  return (
    <span className="cf-avatars" role="img" aria-label={label}>
      {items.map((item, index) => <span key={`${item}-${index}`} className="cf-avatar" aria-hidden="true">{item}</span>)}
      {extra !== undefined && extra > 0 && <span className="cf-avatar cf-avatar-count" aria-hidden="true">+{extra}</span>}
    </span>
  );
}
export function Stepper({ steps, value }: { steps: string[]; value: number }) { return <ol className="cf-stepper">{steps.map((step, index) => <li key={step} className={index < value ? "complete" : index === value ? "active" : ""}><span>{index < value ? "✓" : index + 1}</span>{step}</li>)}</ol>; }
export function Sheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  if (!open) return null;
  return <div className="cf-overlay" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><section className="cf-sheet" role="dialog" aria-modal="true" aria-label={title}><header><strong>{title}</strong><IconButton label="Close" onClick={onClose}>×</IconButton></header><div>{children}</div></section></div>;
}
export function Dialog({ open, title, onClose, children, actions }: { open: boolean; title: string; onClose: () => void; children: ReactNode; actions?: ReactNode }) {
  if (!open) return null;
  return <div className="cf-overlay" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><section className="cf-dialog" role="dialog" aria-modal="true" aria-label={title}><h2>{title}</h2><div>{children}</div>{actions && <footer>{actions}</footer>}</section></div>;
}
export function Menu({ items }: { items: Array<{ label: string; onClick: () => void; danger?: boolean }> }) {
  return <div className="cf-menu">{items.map((item) => <button key={item.label} className={item.danger ? "danger" : ""} onClick={item.onClick}>{item.label}</button>)}</div>;
}
export function Toast({ children }: { children: ReactNode }) { return <div className="cf-toast" role="status">{children}</div>; }
export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) { return <div className="cf-empty"><strong>{title}</strong>{description && <p>{description}</p>}{action}</div>; }
export function Skeleton({ rows = 3 }: { rows?: number }) { return <div className="cf-skeleton" aria-label="Loading">{Array.from({ length: rows }, (_, index) => <span key={index} />)}</div>; }
export function ErrorState({ title = "Could not load this section", description, onRetry }: { title?: string; description?: string; onRetry?: () => void }) { return <div className="cf-error" role="alert"><strong>{title}</strong>{description && <p>{description}</p>}{onRetry && <Button variant="secondary" onClick={onRetry}>Retry</Button>}</div>; }
export function ProgressBar({ value, label }: { value: number; label?: string }) { return <div className="cf-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} aria-label={label}><span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div>; }
export function Logo() { return <span className="cf-logo"><span aria-hidden="true">C</span><strong>ClozeForge</strong></span>; }
