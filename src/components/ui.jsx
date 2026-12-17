import { LoaderCircle } from "lucide-react";

export function Button({ as: Component = "button", type = "button", variant = "primary", size = "medium", loading = false, disabled, className = "", children, ...props }) {
  return (
    <Component
      className={`button button--${variant} button--${size} ${className}`.trim()}
      disabled={Component === "button" ? loading || disabled : undefined}
      type={Component === "button" ? type : undefined}
      {...props}
    >
      {loading && <LoaderCircle aria-hidden="true" className="button-spinner" size={16} />}
      {children}
    </Component>
  );
}

export function PageHeader({ eyebrow, title, description, actions }) {
  return (
    <header className="page-header">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p className="page-description">{description}</p>}
      </div>
      {actions && <div className="page-header-actions">{actions}</div>}
    </header>
  );
}

export function Surface({ className = "", children, ...props }) {
  return <section className={`surface ${className}`.trim()} {...props}>{children}</section>;
}

export function EmptyState({ icon: Icon, title, detail, action }) {
  return (
    <div className="empty-state">
      {Icon && <span className="empty-state-icon"><Icon size={20} aria-hidden="true" /></span>}
      <h2>{title}</h2>
      {detail && <p>{detail}</p>}
      {action}
    </div>
  );
}

export function ErrorMessage({ children, onRetry }) {
  if (!children) return null;
  return (
    <div className="notice notice--error" role="alert">
      <span>{children}</span>
      {onRetry && <button className="text-button" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function LoadingState({ label = "Loading your workspace" }) {
  return (
    <div className="loading-state" role="status">
      <LoaderCircle className="loading-spinner" size={22} />
      <span>{label}</span>
    </div>
  );
}

export function Field({ label, hint, className = "", ...props }) {
  return (
    <label className={`field ${className}`.trim()}>
      <span className="field-label">{label}</span>
      <input className="input" {...props} />
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function TextAreaField({ label, hint, className = "", ...props }) {
  return (
    <label className={`field ${className}`.trim()}>
      <span className="field-label">{label}</span>
      <textarea className="textarea" {...props} />
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}
