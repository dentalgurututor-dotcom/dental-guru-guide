export function SkeletonCardGrid({ count = 6 }) {
  return (
    <div className="card-grid" aria-busy="true" aria-label="Loading items">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="card skeleton-card">
          <div className="skeleton-row">
            <div className="skeleton-line sk-pill" />
            <div className="skeleton-line sk-price" />
          </div>
          <div className="skeleton-line sk-title" />
          <div className="skeleton-line sk-sub" />
          <div className="skeleton-line sk-body" />
          <div className="skeleton-line sk-body short" />
          <div className="skeleton-line sk-btn" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonRows({ count = 4 }) {
  return (
    <div className="form-stack" aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="panel-card skeleton-card">
          <div className="skeleton-line sk-pill" />
          <div className="skeleton-line sk-title" />
          <div className="skeleton-line sk-body" />
        </div>
      ))}
    </div>
  );
}

export function PaginationBar({ page, totalItems, pageSize, onPageChange }) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalItems <= pageSize) return null;
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize + 1;
  const end = Math.min(totalItems, safePage * pageSize);

  return (
    <div className="pagination-bar">
      <button
        type="button"
        className="btn-ghost btn-sm"
        disabled={safePage <= 1}
        onClick={() => onPageChange(safePage - 1)}
      >
        Previous
      </button>
      <span className="muted small tabular">
        Showing {start}–{end} of {totalItems} (Page {safePage}/{totalPages})
      </span>
      <button
        type="button"
        className="btn-ghost btn-sm"
        disabled={safePage >= totalPages}
        onClick={() => onPageChange(safePage + 1)}
      >
        Next
      </button>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, message, actionLabel, onAction }) {
  return (
    <div className="empty-card">
      {Icon && <Icon size={28} className="empty-icon" />}
      <h3>{title}</h3>
      <p className="muted">{message}</p>
      {actionLabel && onAction && (
        <button type="button" className="btn-primary btn-sm" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}
