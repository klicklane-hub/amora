import { useEffect } from "react";
import {
  Check,
  CheckCircle2,
  Loader2,
  Search as SearchIcon,
  ShieldCheck,
  X,
} from "lucide-react";

export function cx(...parts) {
  return parts.filter(Boolean).join(" ");
}

export function initials(name = "") {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

export function Avatar({ name = "", src, size = "md", online, verified, className }) {
  return (
    <span className={cx("avatar", `avatar-${size}`, className)}>
      <span className="avatar-fallback">{initials(name) || "A"}</span>
      {src && (
        <img
          src={src}
          alt=""
          loading="lazy"
          onError={(event) => {
            event.currentTarget.style.display = "none";
          }}
        />
      )}
      {online && <i className="avatar-online" aria-label="Online" />}
      {verified && (
        <i className="avatar-verified" aria-label="Verified">
          <Check size={10} strokeWidth={3} />
        </i>
      )}
    </span>
  );
}

export function Button({
  children,
  variant = "primary",
  size = "md",
  icon: Icon,
  iconRight: RightIcon,
  loading = false,
  full = false,
  className,
  ...props
}) {
  return (
    <button
      className={cx("btn", `btn-${variant}`, `btn-${size}`, full && "btn-block", className)}
      disabled={loading || props.disabled}
      {...props}
    >
      {loading ? <Loader2 size={16} className="spin" /> : Icon ? <Icon size={16} /> : null}
      <span>{children}</span>
      {RightIcon && <RightIcon size={16} />}
    </button>
  );
}

export function IconButton({ icon: Icon, label, variant = "ghost", className, ...props }) {
  return (
    <button
      type="button"
      className={cx("icon-btn", `icon-btn-${variant}`, className)}
      aria-label={label}
      title={label}
      {...props}
    >
      <Icon size={18} />
    </button>
  );
}

export function Badge({ children, tone = "neutral", icon: Icon, className }) {
  return (
    <span className={cx("badge", `badge-${tone}`, className)}>
      {Icon && <Icon size={12} />}
      {children}
    </span>
  );
}

export function Verified({ compact = false }) {
  return (
    <span className={cx("verified-label", compact && "verified-compact")}>
      <ShieldCheck size={13} /> Verified
    </span>
  );
}

export function Card({ children, className, padded = true }) {
  return <section className={cx("card", padded && "card-padded", className)}>{children}</section>;
}

export function SectionHeader({ eyebrow, title, description, action, className }) {
  return (
    <div className={cx("section-header", className)}>
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {action && <div className="section-action">{action}</div>}
    </div>
  );
}

export function Field({ label, hint, error, children, className }) {
  return (
    <label className={cx("field", className)}>
      {label && <span className="field-label">{label}</span>}
      {children}
      {error ? <span className="field-error">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

export function Input(props) {
  return <input className={cx("input", props.className)} {...props} />;
}

export function Textarea(props) {
  return <textarea className={cx("input", "textarea", props.className)} {...props} />;
}

export function Select({ children, ...props }) {
  return (
    <select className="input select" {...props}>
      {children}
    </select>
  );
}

export function Toggle({ checked, onChange, label, description, disabled }) {
  return (
    <label className={cx("toggle-row", disabled && "is-disabled")}>
      <span className="toggle-copy">
        {label && <strong>{label}</strong>}
        {description && <small>{description}</small>}
      </span>
      <input
        type="checkbox"
        checked={Boolean(checked)}
        onChange={(event) => onChange?.(event.target.checked)}
        disabled={disabled}
      />
      <span className="toggle-track" aria-hidden="true">
        <span className="toggle-thumb" />
      </span>
    </label>
  );
}

export function Modal({ open, onClose, title, eyebrow, children, size = "md", footer }) {
  useEffect(() => {
    if (!open) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event) => event.key === "Escape" && onClose?.();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className={cx("modal", `modal-${size}`)}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === "string" ? title : "Dialog"}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button className="modal-close" onClick={onClose} aria-label="Close">
          <X size={18} />
        </button>
        {(title || eyebrow) && (
          <header className="modal-head">
            {eyebrow && <div className="eyebrow">{eyebrow}</div>}
            {title && <h2>{title}</h2>}
          </header>
        )}
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-footer">{footer}</footer>}
      </div>
    </div>
  );
}

export function EmptyState({ icon: Icon = CheckCircle2, title, description, action, className }) {
  return (
    <div className={cx("empty-state", className)}>
      <span className="empty-icon">
        <Icon size={26} />
      </span>
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}

export function Notice({ children, tone = "info", onClose }) {
  if (!children) return null;
  return (
    <div className={cx("notice", `notice-${tone}`)}>
      <span>{children}</span>
      {onClose && (
        <button onClick={onClose} aria-label="Dismiss">
          <X size={14} />
        </button>
      )}
    </div>
  );
}

export function Tabs({ tabs, value, onChange, className }) {
  return (
    <div className={cx("tabs", className)} role="tablist">
      {tabs.map((tab) => {
        const key = typeof tab === "string" ? tab : tab.id;
        const label = typeof tab === "string" ? tab : tab.label;
        const count = typeof tab === "string" ? undefined : tab.count;
        return (
          <button
            key={key}
            role="tab"
            aria-selected={value === key}
            className={cx("tab", value === key && "active")}
            onClick={() => onChange(key)}
          >
            {label}
            {count !== undefined && <span className="tab-count">{count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function Stat({ label, value, icon: Icon, delta, tone }) {
  return (
    <Card className="stat-card">
      <div className="stat-top">
        <span className={cx("stat-icon", tone && `stat-${tone}`)}>
          {Icon && <Icon size={18} />}
        </span>
        {delta && <span className="stat-delta">{delta}</span>}
      </div>
      <strong>{value}</strong>
      <small>{label}</small>
    </Card>
  );
}

export function Progress({ value = 0, className }) {
  return (
    <div className={cx("progress", className)}>
      <span style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder = "Search…", className }) {
  return (
    <label className={cx("search-input", className)}>
      <SearchIcon size={16} />
      <input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} />
    </label>
  );
}

export function Skeleton({ className }) {
  return <div className={cx("skeleton", className)} />;
}

export function KeyValue({ label, value }) {
  return (
    <div className="key-value">
      <span>{label}</span>
      <strong>{value ?? "—"}</strong>
    </div>
  );
}
