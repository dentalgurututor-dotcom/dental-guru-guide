import { useMemo, useState } from 'react';
import {
  APP_NAME,
  COHORT_TYPES,
  EQUIPMENT_OPTIONS,
  PACKAGE_PRESETS,
  formatINR,
} from '../config';
import { EXAMPLE_COHORTS, LOGBOOK_CASES } from '../data/contentData';
import {
  IconAward,
  IconCalendar,
  IconCheckCircle,
  IconMapPin,
  IconPrinter,
  IconRefresh,
  IconSearch,
  IconUsers,
  IconX,
} from './Icons';

export default function CohortsView({
  user,
  listings,
  seatCounts,
  loading,
  showSamples,
  onToggleSamples,
  geoQuery,
  onGeoQuery,
  onRefresh,
  onApply,
  onHostCohort,
  reviewsByListing = {},
  notify,
}) {
  const [selectedTag, setSelectedTag] = useState('');
  const [formatFilter, setFormatFilter] = useState('all');
  const [printMode, setPrintMode] = useState(null); // null | 'logbook' | 'certificate'
  const [certName, setCertName] = useState(user?.full_name || '');
  const [certClinic, setCertClinic] = useState('');
  const [certDates, setCertDates] = useState('');

  const liveCohorts = useMemo(
    () => listings.filter((l) => COHORT_TYPES.includes(l.listing_type)),
    [listings]
  );

  const sourceList = liveCohorts.length > 0 ? liveCohorts : showSamples ? EXAMPLE_COHORTS : [];
  const usingSamples = liveCohorts.length === 0 && showSamples;

  const filtered = useMemo(() => {
    const q = geoQuery.trim().toLowerCase();
    return sourceList.filter((item) => {
      if (user?.role === 'student_intern' && item.listing_type === 'mentorship') return false;
      if (formatFilter !== 'all' && item.listing_type !== formatFilter) return false;
      if (
        selectedTag &&
        !(item.case_tags || []).includes(selectedTag) &&
        !(item.clinics?.equipment_tags || []).includes(selectedTag)
      ) {
        return false;
      }
      if (q) {
        const hit =
          item.clinics?.area?.toLowerCase().includes(q) ||
          item.clinics?.pincode?.includes(q) ||
          item.clinics?.clinic_name?.toLowerCase().includes(q) ||
          item.title?.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [sourceList, user, formatFilter, selectedTag, geoQuery]);

  return (
    <div className="section-stack">
      <div className="view-hero-bar">
        <div>
          <h2 className="view-title">Small-Batch Clinical Immersion Cohorts</h2>
          <p className="muted">
            Curated 3–4 observer batches in multi-chair clinics. Shadow real rotary endo, Zirconia, scanners &amp; implants — with a printable logbook &amp; completion certificate.
          </p>
        </div>
        <div className="btn-group">
          <button className="btn-ghost btn-sm" onClick={() => setPrintMode('logbook')}>
            <IconPrinter size={15} /> Logbook PDF
          </button>
          <button className="btn-ghost btn-sm" onClick={() => setPrintMode('certificate')}>
            <IconAward size={15} /> Certificate
          </button>
          <button className="btn-primary btn-sm" onClick={onHostCohort}>
            Host a Batch
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="filter-panel">
        <div className="search-row">
          <div className="search-input-wrap">
            <IconSearch size={16} />
            <input
              type="search"
              placeholder="Search area, pin code (e.g. HSR, 560102), or clinic..."
              value={geoQuery}
              onChange={(e) => onGeoQuery(e.target.value)}
            />
          </div>
          <select
            className="compact-select"
            value={formatFilter}
            onChange={(e) => setFormatFilter(e.target.value)}
          >
            <option value="all">All Formats</option>
            <option value="cohort_2day">2-Day Intensive (₹1,499)</option>
            <option value="cohort_7day">7-Day Immersion (₹2,499)</option>
            {user?.role !== 'student_intern' && (
              <option value="mentorship">15-Day Mentorship (₹4,999)</option>
            )}
          </select>
          <button className="btn-ghost" onClick={onRefresh} disabled={loading}>
            <IconRefresh size={15} />
          </button>
        </div>

        <div className="chip-scroll">
          <button
            className={`chip ${selectedTag === '' ? 'chip-active' : ''}`}
            onClick={() => setSelectedTag('')}
          >
            All Cases
          </button>
          {EQUIPMENT_OPTIONS.map((tag) => (
            <button
              key={tag}
              className={`chip ${selectedTag === tag ? 'chip-active' : ''}`}
              onClick={() => setSelectedTag(selectedTag === tag ? '' : tag)}
            >
              {tag}
            </button>
          ))}
        </div>
      </div>

      {usingSamples && (
        <div className="banner banner-info banner-flex">
          <span>
            <strong>Example Preview Mode:</strong> Showing sample cohort cards so you can preview the layout. They hide automatically once a clinic publishes a live batch.
          </span>
          <button className="btn-link" onClick={onToggleSamples}>Hide samples</button>
        </div>
      )}

      {!showSamples && liveCohorts.length === 0 && (
        <div className="banner banner-neutral banner-flex">
          <span>No live cohorts published yet.</span>
          <button className="btn-link" onClick={onToggleSamples}>Show example layout</button>
        </div>
      )}

      {user?.role === 'student_intern' && (
        <div className="banner banner-warn">
          <strong>Intern / Student Scope:</strong> Unregistered observers are limited strictly to chairside observation, case discussions, and model work — no live-patient procedures, diagnosis, or prescriptions.
        </div>
      )}

      <div className="card-grid">
        {filtered.length === 0 ? (
          <div className="empty-card">
            <IconUsers size={28} className="empty-icon" />
            <h3>No open cohorts match right now</h3>
            <p className="muted">Try clearing your area/case filter, or host the first pilot batch from your clinic profile.</p>
            <button className="btn-primary" onClick={onHostCohort}>Host a Cohort Batch</button>
          </div>
        ) : (
          filtered.map((item) => {
            const maxSeats = item.max_seats || 4;
            const taken = item.isDemo ? item.taken_demo || 0 : seatCounts[item.id] || 0;
            const left = Math.max(0, maxSeats - taken);
            const pct = Math.min(100, Math.round((taken / maxSeats) * 100));
            const tags = item.case_tags?.length ? item.case_tags : item.clinics?.equipment_tags || [];
            return (
              <article key={item.id} className={`card listing-card ${item.isDemo ? 'demo-card' : ''}`}>
                <div className="listing-top">
                  <div className="badge-row">
                    <span className="badge badge-teal">
                      {PACKAGE_PRESETS[item.listing_type]?.shortLabel || item.listing_type.replace('_', ' ')}
                    </span>
                    {item.isDemo && <span className="badge badge-sample">Example Preview</span>}
                  </div>
                  {user?.role !== 'clinic' && <span className="price">{formatINR(item.student_fee)}</span>}
                </div>

                <h3>{item.title}</h3>
                <p className="meta-line">
                  <IconMapPin size={14} />
                  <span>
                    <strong>{item.clinics?.clinic_name}</strong>
                    {item.clinics?.is_verified && (
                      <span className="verified-inline" title="Verified clinic"><IconCheckCircle size={13} /></span>
                    )}
                    {' · '}{item.clinics?.area} ({item.clinics?.pincode})
                  </span>
                </p>

                {item.schedule_dates && (
                  <p className="schedule-line"><IconCalendar size={14} /> {item.schedule_dates}</p>
                )}

                <p className="desc">{item.description}</p>

                {tags.length > 0 && (
                  <div className="tag-row">
                    {tags.slice(0, 4).map((t) => (
                      <span key={t} className="mini-tag">{t}</span>
                    ))}
                  </div>
                )}

                <div className="seat-meter">
                  <div className="seat-labels">
                    <span>{left > 0 ? `${left} of ${maxSeats} seats left` : 'Batch full'}</span>
                    <span>Max {maxSeats} observers</span>
                  </div>
                  <div className="seat-track">
                    <div className={`seat-fill ${left === 0 ? 'full' : ''}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>

                {!item.isDemo && reviewsByListing[item.id] && (
                  <div className="muted small">
                    <strong>{(reviewsByListing[item.id].sum / reviewsByListing[item.id].count).toFixed(1)} ★</strong> ({reviewsByListing[item.id].count} review{reviewsByListing[item.id].count === 1 ? '' : 's'})
                  </div>
                )}

                <div className="card-footer-row">
                  <button
                    className="btn-primary btn-block"
                    disabled={left === 0 || item.isDemo}
                    onClick={() => onApply(item)}
                  >
                    {item.isDemo ? 'Sample Card — Live Soon' : left === 0 ? 'Waitlist Full' : user?.role === 'clinic' ? 'Host View Only' : `Reserve Seat · ${formatINR(item.student_fee)}`}
                  </button>
                  {!item.isDemo && (
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      onClick={() => {
                        const url = `${window.location.origin}/?cohort=${item.id}`;
                        if (navigator.clipboard) navigator.clipboard.writeText(url).catch(() => {});
                        if (notify) notify('Share link copied!');
                      }}
                    >
                      Share
                    </button>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* Printable Logbook / Certificate Modal */}
      {printMode && (
        <div className="modal-backdrop" onClick={() => setPrintMode(null)}>
          <div className="modal-card modal-wide print-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head no-print">
              <h2>{printMode === 'logbook' ? 'Modern Dentistry Observership Logbook' : 'Certificate of Clinical Observership'}</h2>
              <button className="icon-close" onClick={() => setPrintMode(null)}><IconX size={18} /></button>
            </div>

            {printMode === 'certificate' && (
              <div className="form-grid-3 no-print" style={{ marginBottom: 14 }}>
                <input placeholder="Observer Name" value={certName} onChange={(e) => setCertName(e.target.value)} />
                <input placeholder="Host Clinic Name" value={certClinic} onChange={(e) => setCertClinic(e.target.value)} />
                <input placeholder="Dates (e.g. Jan 10–11, 2027)" value={certDates} onChange={(e) => setCertDates(e.target.value)} />
              </div>
            )}

            {printMode === 'logbook' ? (
              <div className="printable-area logbook-doc">
                <div className="doc-header">
                  <div>
                    <span className="doc-kicker">{APP_NAME} · Structured Pilot Kit</span>
                    <h3>Modern Dentistry &amp; Private Practice Logbook</h3>
                  </div>
                  <div className="doc-meta">Observer: _______________<br />Date: _______________</div>
                </div>
                <p className="doc-note">
                  Scope note: Unregistered students/interns are strictly limited to chairside observation, case discussions, and non-patient model work. No diagnosis, prescriptions, or live-patient procedures.
                </p>
                <table className="doc-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Modern Private-Practice Case / Workflow</th>
                      <th>Observed</th>
                      <th>Key Takeaway / Notes</th>
                      <th>Doctor Sign</th>
                    </tr>
                  </thead>
                  <tbody>
                    {LOGBOOK_CASES.map((c, idx) => (
                      <tr key={c}>
                        <td>{idx + 1}</td>
                        <td>{c}</td>
                        <td className="check-col">☐</td>
                        <td></td>
                        <td></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="doc-sign-row">
                  <div>Observer Signature: _____________________</div>
                  <div>Mentor / Clinic Stamp: _____________________</div>
                </div>
              </div>
            ) : (
              <div className="printable-area cert-doc">
                <div className="cert-border">
                  <span className="doc-kicker">{APP_NAME}</span>
                  <h3>Certificate of Clinical Observership</h3>
                  <p className="cert-sub">This certifies that</p>
                  <div className="cert-name">{certName || 'Dr. ______________________'}</div>
                  <p className="cert-body">
                    has completed a structured small-batch private-practice observership covering modern clinical workflows, treatment planning, and sterilization protocols at{' '}
                    <strong>{certClinic || '_______________________'}</strong>
                    {certDates ? ` on ${certDates}` : ''}.
                  </p>
                  <p className="cert-scope">
                    (Participation strictly restricted to observation &amp; case discussion per regulatory scope.)
                  </p>
                  <div className="doc-sign-row" style={{ marginTop: 32 }}>
                    <div>Mentor Dentist &amp; Seal<br />_______________________</div>
                    <div>Program Coordinator<br />{APP_NAME}</div>
                  </div>
                </div>
              </div>
            )}

            <div className="modal-actions no-print">
              <button className="btn-primary" onClick={() => window.print()}>
                <IconPrinter size={16} /> Print / Save as PDF
              </button>
              <button className="btn-ghost" onClick={() => setPrintMode(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
