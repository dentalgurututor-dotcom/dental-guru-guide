import { useEffect, useState } from 'react';
import { getBannerFallbackSrc, getBannerSrc } from '../config';
import { LOWER_ROW, UPPER_ROW } from '../data/fdiTeethData';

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
      <button type="button" className="btn-ghost btn-sm" disabled={safePage <= 1} onClick={() => onPageChange(safePage - 1)}>
        Previous
      </button>
      <span className="muted small tabular">
        Showing {start}–{end} of {totalItems} (Page {safePage}/{totalPages})
      </span>
      <button type="button" className="btn-ghost btn-sm" disabled={safePage >= totalPages} onClick={() => onPageChange(safePage + 1)}>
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

export function ProgressRing({ value = 0, size = 56, stroke = 5, label = '', color = 'var(--teal)' }) {
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (pct / 100) * c;
  return (
    <div className="progress-ring-wrap" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-label={`${pct}%`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dashoffset 0.25s ease' }}
        />
      </svg>
      <span className="progress-ring-text tabular">{label || `${pct}%`}</span>
    </div>
  );
}

function DentalHeaderMotif({ variant = 'tooth' }) {
  if (variant === 'arch') {
    return (
      <svg className="banner-motif" viewBox="0 0 180 90" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <path d="M18 72 C 42 18, 138 18, 162 72" strokeDasharray="4 5" opacity="0.55" />
        {[34, 54, 76, 104, 126, 146].map((cx, i) => (
          <rect key={cx} x={cx - 6} y={i === 2 || i === 3 ? 25 : i === 1 || i === 4 ? 32 : 44} width="12" height="16" rx="5" opacity="0.7" />
        ))}
      </svg>
    );
  }
  if (variant === 'grid') {
    return (
      <svg className="banner-motif" viewBox="0 0 160 80" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        <rect x="14" y="14" width="28" height="24" rx="6" opacity="0.55" />
        <rect x="52" y="14" width="28" height="24" rx="6" opacity="0.35" />
        <rect x="90" y="14" width="56" height="24" rx="6" opacity="0.5" />
        <rect x="14" y="46" width="52" height="22" rx="6" opacity="0.4" />
        <rect x="76" y="46" width="70" height="22" rx="6" opacity="0.6" />
        <path d="M111 21v10M106 26h10" strokeWidth="2" opacity="0.8" />
      </svg>
    );
  }
  if (variant === 'pulse') {
    return (
      <svg className="banner-motif" viewBox="0 0 160 80" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M8 58 H40 L52 34 L66 64 L82 18 L96 52 L110 42 H152" strokeLinecap="round" strokeLinejoin="round" opacity="0.6" />
        <circle cx="82" cy="18" r="4" fill="currentColor" opacity="0.75" />
      </svg>
    );
  }
  return (
    <svg className="banner-motif" viewBox="0 0 120 90" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M60 22c-7.5 0-13-6-20.5-4.2C29 20.5 27 33 30 46c2.5 10.5 5 17 6.8 28 1.2 7 7.5 7 9.8-.8 2-6.5 5-14 13.4-14s11.4 7.5 13.4 14c2.3 7.8 8.6 7.8 9.8.8 1.8-11 4.3-17.5 6.8-28 3-13 1-25.5-9.5-28.2C73 16 67.5 22 60 22Z" opacity="0.55" />
      <path d="M60 32v14M53 39h14" strokeWidth="2.2" opacity="0.8" />
    </svg>
  );
}

export function BannerMedia({ bannerKey = '', src = '', fallbackSrc = '', alt = '', className = '', eager = false, width = 560, height = 315 }) {
  const resolvedPrimary = src || (bannerKey ? getBannerSrc(bannerKey) : '');
  const resolvedFallback = fallbackSrc || (bannerKey ? getBannerFallbackSrc(bannerKey) : '');
  const [imgSrc, setImgSrc] = useState(resolvedPrimary);
  const [usedFallback, setUsedFallback] = useState(false);

  useEffect(() => {
    setImgSrc(resolvedPrimary);
    setUsedFallback(false);
  }, [resolvedPrimary]);

  const isSvg = !imgSrc || /\.svg(\?|$)/i.test(imgSrc);

  function handleError() {
    if (!usedFallback && resolvedFallback && imgSrc !== resolvedFallback) {
      setUsedFallback(true);
      setImgSrc(resolvedFallback);
    }
  }

  return (
    <img
      src={imgSrc}
      alt={alt}
      onError={handleError}
      className={`${className} ${isSvg ? 'media-svg' : 'media-photo'}`.trim()}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      width={width}
      height={height}
    />
  );
}

export function SectionBanner({ kicker, title, subtitle, accent = 'emerald', motif = 'tooth', bannerKey = '', illustration = '', illustrationAlt = '', actions }) {
  const hasMedia = Boolean(bannerKey || illustration);
  const primarySrc = illustration || (bannerKey ? getBannerSrc(bannerKey) : '');
  const fallbackSrc = bannerKey ? getBannerFallbackSrc(bannerKey) : '';
  const isLikelyPhoto = Boolean(primarySrc && !/\.svg(\?|$)/i.test(primarySrc));

  return (
    <section className={`section-banner tone-${accent} ${hasMedia ? 'has-illustration' : ''}`}>
      {!hasMedia && <DentalHeaderMotif variant={motif} />}
      <div className="section-banner-left">
        <div className="section-banner-copy">
          {kicker && <span className="section-kicker">{kicker}</span>}
          <h2 className="section-banner-title">{title}</h2>
          {subtitle && <p className="section-banner-sub">{subtitle}</p>}
        </div>
        {actions && <div className="section-banner-actions">{actions}</div>}
      </div>
      {hasMedia && (
        <div className={`banner-illus-frame ${isLikelyPhoto ? 'photo-mode' : 'svg-mode'}`}>
          <BannerMedia
            bannerKey={bannerKey}
            src={primarySrc}
            fallbackSrc={fallbackSrc}
            alt={illustrationAlt || title}
            className="banner-illustration"
            width={560}
            height={280}
          />
        </div>
      )}
    </section>
  );
}

export function HowItWorksStrip({ label = 'How it works', steps = [], note = '' }) {
  if (!steps.length) return null;
  return (
    <div className="how-strip" aria-label={label}>
      <div className="how-strip-steps">
        {steps.map((step, idx) => (
          <div key={step} className="how-step">
            <span className="how-num tabular">{idx + 1}</span>
            <span className="how-text">{step}</span>
          </div>
        ))}
      </div>
      {note && <div className="how-note">{note}</div>}
    </div>
  );
}

export function FdiToothChart({ mode = 'reference', selectedFdis = [], onSelectTooth }) {
  const [activeTooth, setActiveTooth] = useState(UPPER_ROW[10]);

  function handleClick(tooth) {
    setActiveTooth(tooth);
    if (onSelectTooth) onSelectTooth(tooth);
  }

  return (
    <div className="fdi-chart-box">
      <div className="fdi-arch-label">
        <span>Upper Right (Q1)</span>
        <span className="fdi-mid-label">Maxillary Arch</span>
        <span>Upper Left (Q2)</span>
      </div>
      <div className="fdi-row">
        {UPPER_ROW.map((t, i) => {
          const isSelected = mode === 'picker' ? selectedFdis.includes(t.fdi) : activeTooth?.fdi === t.fdi;
          return (
            <button
              key={t.fdi}
              type="button"
              onClick={() => handleClick(t)}
              className={`fdi-tooth ${t.type.toLowerCase()} ${isSelected ? 'selected' : ''} ${i === 7 ? 'midline-right' : ''}`}
              title={`${t.fdi} — ${t.name}`}
            >
              <span className="fdi-num tabular">{t.fdi}</span>
              <span className="fdi-short">{t.short}</span>
            </button>
          );
        })}
      </div>

      <div className="fdi-divider" />

      <div className="fdi-row">
        {LOWER_ROW.map((t, i) => {
          const isSelected = mode === 'picker' ? selectedFdis.includes(t.fdi) : activeTooth?.fdi === t.fdi;
          return (
            <button
              key={t.fdi}
              type="button"
              onClick={() => handleClick(t)}
              className={`fdi-tooth ${t.type.toLowerCase()} ${isSelected ? 'selected' : ''} ${i === 7 ? 'midline-right' : ''}`}
              title={`${t.fdi} — ${t.name}`}
            >
              <span className="fdi-short">{t.short}</span>
              <span className="fdi-num tabular">{t.fdi}</span>
            </button>
          );
        })}
      </div>
      <div className="fdi-arch-label">
        <span>Lower Right (Q4)</span>
        <span className="fdi-mid-label">Mandibular Arch</span>
        <span>Lower Left (Q3)</span>
      </div>

      {activeTooth && (
        <div className="fdi-detail-strip">
          <div>
            <strong>Tooth #{activeTooth.fdi} — {activeTooth.name}</strong>
            <div className="muted small">{activeTooth.quadName} · {activeTooth.type}</div>
          </div>
          <div className="fdi-facts">
            <span className="mini-tag">{activeTooth.roots}</span>
            <span className="mini-tag">{activeTooth.canals}</span>
          </div>
        </div>
      )}
    </div>
  );
}
