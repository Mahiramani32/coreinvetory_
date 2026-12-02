// Small shared pieces used on several pages.

const STATUS_CLASS = {
  Available: "tag-ok",
  "Low Stock": "tag-low",
  "Out of Stock": "tag-out",
};

export function StatusTag({ status }) {
  return <span className={`tag ${STATUS_CLASS[status] || "tag-muted"}`}>{status}</span>;
}

// Bar showing how much stock is left. The thin tick is the minimum stock level,
// so the bar is full at twice the minimum. Past that point it stays full.
export function StockGauge({ quantity, minimum, status }) {
  const q = Number(quantity) || 0;
  const min = Number(minimum) || 0;
  const fill = min > 0 ? Math.min(q / (min * 2), 1) : q > 0 ? 1 : 0;
  const cls = status === "Out of Stock" ? "out" : status === "Low Stock" ? "low" : "";
  return (
    <div
      className={`gauge ${cls}`}
      style={{ "--fill": fill }}
      role="img"
      aria-label={`${q} in stock, minimum ${min}`}
    >
      <span />
    </div>
  );
}

export function Skeleton({ width = "100%", height }) {
  return <div className="skeleton" style={{ width, height }} aria-hidden="true" />;
}

export function SkeletonRows({ rows = 5, cols = 4 }) {
  return (
    <div className="panel-body" style={{ display: "grid", gap: 18 }} aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 24 }}>
          {Array.from({ length: cols }, (_, c) => (
            <Skeleton key={c} width={c === 0 ? "80%" : "60%"} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ title, children, actions }) {
  return (
    <div className="empty">
      <div className="empty-title">{title}</div>
      {children && <div>{children}</div>}
      {actions && <div className="empty-actions">{actions}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="page-head">
      <div>
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="page-sub">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

export function Field({ label, hint, error, children }) {
  return (
    <label className="field-group">
      <span className="label">{label}</span>
      {children}
      {hint && !error && <span className="hint">{hint}</span>}
      {error && <span className="field-error">{error}</span>}
    </label>
  );
}

export const money = (n) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(n) || 0);

export const dateTime = (value) =>
  new Date(value).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
