import { useEffect, useMemo, useState } from 'react';
import {
  APP_NAME,
  COHORT_TYPES,
  EQUIPMENT_OPTIONS,
  PACKAGE_PRESETS,
  formatINR,
  getBannerSrc,
} from '../config';
import { EXAMPLE_COHORTS, LOGBOOK_CASES } from '../data/contentData';
import { useDebounce } from '../utils/useDebounce';
import { useBookmarks } from '../utils/useBookmarks';
import { getBatchDateStub, isBatchExpired } from '../utils/batchDates';
import { matchesLocationSearch, resolveCanonicalArea } from '../utils/locations';
import {
  IconAward,
  IconBookmark,
  IconCalendar,
  IconCheck,
  IconCheckCircle,
  IconMapPin,
  IconPrinter,
  IconRefresh,
  IconSearch,
  IconUsers,
  IconX,
} from './Icons';
import { HowItWorksStrip, PaginationBar, ProgressRing, SectionBanner, SkeletonCardGrid } from './UiPrimitives';

const OBSERVER_GOALS = [
  'Single-sitting rotary RCT workflow',
  'Rubber dam isolation setup',
  'Zirconia crown prep & scan',
  'Treatment plan & fee script',
  'Autoclave & BMW zone flow',
];



export default function CohortsView({
  user,
  listings,
  seatCounts,
  loading,
  showSamples,
  onToggleSamples,
  geoQuery,
  onGeoQuery,
  clinicFilter,
  onClearClinicFilter,
  onRefresh,
  onApply,
  onHostCohort,
}) {
  const [selectedTag, setSelectedTag] = useState('');
  const [formatFilter, setFormatFilter] = useState('all');
  const [savedOnly, setSavedOnly] = useState(false);
  const [printMode, setPrintMode] = useState(null);
  const [certName, setCertName] = useState(user?.full_name || '');
  const [certClinic, setCertClinic] = useState('');
  const [certDates, setCertDates] = useState('');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 8;

  const goalsKey = `dgg_obs_goals_${user?.id || 'guest'}`;
  const [checkedGoals, setCheckedGoals] = useState(() => {
    try { return JSON.parse(localStorage.getItem(goalsKey) || '[]'); } catch { return []; }
  });
  useEffect(() => {
    try { setCheckedGoals(JSON.parse(localStorage.getItem(goalsKey) || '[]')); } catch { setCheckedGoals([]); }
  }, [goalsKey]);

  function toggleGoal(goal) {
    setCheckedGoals((prev) => {
      const next = prev.includes(goal) ? prev.filter((g) => g !== goal) : [...prev, goal];
      try { localStorage.setItem(goalsKey, JSON.stringify(next)); } catch {}
      return next;
    });
  }

  const bookmarks = useBookmarks('cohorts', user?.id);
  const debouncedQuery = useDebounce(geoQuery, 300);

  const liveCohorts = useMemo(
    () => listings.filter((l) => COHORT_TYPES.includes(l.listing_type) && !isBatchExpired(l)),
    [listings]
  );

  const sourceList = liveCohorts.length > 0 ? liveCohorts : showSamples ? EXAMPLE_COHORTS : [];
  const usingSamples = liveCohorts.length === 0 && showSamples;

  const filtered = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    return sourceList.filter((item) => {
      if (user?.role === 'student_intern' && item.listing_type === 'mentorship') return false;
      if (formatFilter !== 'all' && item.listing_type !== formatFilter) return false;
      if (savedOnly && !bookmarks.isSaved(item.id)) return false;
      if (
        selectedTag &&
        !(item.case_tags || []).includes(selectedTag) &&
        !(item.clinics?.equipment_tags || []).includes(selectedTag)
      ) {
        return false;
      }
      if (clinicFilter?.id && item.clinic_id !== clinicFilter.id) return false;
      if (q && !matchesLocationSearch(q, {
        area: item.clinics?.area,
        pincode: item.clinics?.pincode,
        name: item.clinics?.clinic_name,
        address: item.clinics?.address,
        branchLabel: item.clinics?.branch_label,
        title: item.title,
      })) return false;
      return true;
    });
  }, [sourceList, user, formatFilter, savedOnly, bookmarks.savedIds, selectedTag, clinicFilter, debouncedQuery]);

  useEffect(() => { setPage(1); }, [debouncedQuery, formatFilter, selectedTag, savedOnly, clinicFilter]);
  const paged = useMemo(() => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [filtered, page]);

  const goalsPct = Math.round((checkedGoals.length / OBSERVER_GOALS.length) * 100);

  return (
    <div className="section-stack tone-scope-emerald">
      <SectionBanner
        accent="emerald"
        illustration={getBannerSrc('cohorts')}
        illustrationAlt="Small-batch clinical observation monitor, logbook and 4 observer seats"
        kicker="Batch Pass Schedule"
        title="Small-Batch Clinical Immersion Cohorts"
        subtitle="3–4 observer rotations in opt-in multi-chair practices — rotary endo, Zirconia, scanners & implants."
        actions={
          <>
            <button className="btn-banner-ghost btn-sm" onClick={() => setPrintMode('logbook')}>
              <IconPrinter size={15} /> Logbook PDF
            </button>
            <button className="btn-banner-ghost btn-sm" onClick={() => setPrintMode('certificate')}>
              <IconAward size={15} /> Certificate
            </button>
            <button className="btn-banner-primary btn-sm" onClick={onHostCohort}>
              Host a Batch
            </button>
          </>
        }
      />

      <HowItWorksStrip
        steps={[
          'Pick a 2-day or 7-day batch matching the cases you want to watch.',
          'Submit a seat request — seat locks only after UPI payment approval.',
          'Shadow real clinic workflows & print your Logbook + Observership Certificate.',
        ]}
      />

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
          <select className="compact-select" value={formatFilter} onChange={(e) => setFormatFilter(e.target.value)}>
            <option value="all">All Formats</option>
            <option value="cohort_2day">2-Day Intensive (₹1,499)</option>
            <option value="cohort_7day">7-Day Immersion (₹2,499)</option>
            {user?.role !== 'student_intern' && (
              <option value="mentorship">15-Day Mentorship (₹4,999)</option>
            )}
          </select>
          <button
            type="button"
            className={`btn-ghost btn-sm ${savedOnly ? 'btn-active-tint' : ''}`}
            onClick={() => setSavedOnly((s) => !s)}
          >
            <IconBookmark size={14} filled={savedOnly} /> Saved ({bookmarks.count})
          </button>
          <button className="btn-ghost" onClick={onRefresh} disabled={loading}>
            <IconRefresh size={15} />
          </button>
        </div>

        <div className="chip-scroll">
          <button className={`chip ${selectedTag === '' ? 'chip-active' : ''}`} onClick={() => setSelectedTag('')}>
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

      {clinicFilter && (
        <div className="banner banner-info banner-flex">
          <span>Showing batches strictly for <strong>{clinicFilter.label}</strong></span>
          <button type="button" className="btn-link" onClick={onClearClinicFilter}>Clear clinic filter ×</button>
        </div>
      )}

      <div className="cohorts-split">
        <div className="cohorts-main-col">
          {usingSamples && (
            <div className="banner banner-info banner-flex">
              <span><strong>Example Preview:</strong> Sample batches hide automatically once real clinics publish.</span>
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

          {loading && liveCohorts.length === 0 ? (
            <SkeletonCardGrid count={3} />
          ) : filtered.length === 0 ? (
            <div className="empty-card">
              <IconUsers size={28} className="empty-icon" />
              <h3>No open cohorts match right now</h3>
              <p className="muted">Try clearing your area/case filter, or host the next weekend batch from your clinic profile.</p>
              <button className="btn-primary" onClick={onHostCohort}>Host a Cohort Batch</button>
            </div>
          ) : (
            <div className="ticket-stack">
              {paged.map((item) => {
                const maxSeats = item.max_seats || 4;
                const taken = item.isDemo ? item.taken_demo || 0 : seatCounts[item.id] || 0;
                const left = Math.max(0, maxSeats - taken);
                const tags = item.case_tags?.length ? item.case_tags : item.clinics?.equipment_tags || [];
                const stub = getBatchDateStub(item);
                const saved = bookmarks.isSaved(item.id);
                return (
                  <article key={item.id} className={`batch-ticket ${item.isDemo ? 'demo-card' : ''}`}>
                    <div className="ticket-stub">
                      <span className="stub-top">{stub.top}</span>
                      <strong className="stub-num tabular">{stub.bottom}</strong>
                      <span className="stub-tag">{PACKAGE_PRESETS[item.listing_type]?.shortLabel || 'Cohort'}</span>
                    </div>

                    <div className="ticket-body">
                      <div className="ticket-head">
                        <div>
                          <div className="badge-row">
                            {item.isDemo && <span className="badge badge-sample">Example Preview</span>}
                            <span className="badge badge-teal">{item.duration_days || 2} Days</span>
                          </div>
                          <h3>{item.title}</h3>
                        </div>
                        <button
                          type="button"
                          className={`icon-bookmark-btn ${saved ? 'saved' : ''}`}
                          onClick={() => bookmarks.toggle(item.id)}
                          title={saved ? 'Remove bookmark' : 'Save batch'}
                        >
                          <IconBookmark size={16} filled={saved} />
                        </button>
                      </div>

                      <p className="meta-line">
                        <IconMapPin size={14} />
                        <span>
                          <strong>{item.clinics?.clinic_name}</strong>
                          {item.clinics?.is_verified && (
                            <span className="verified-inline" title="Verified clinic"><IconCheckCircle size={13} /></span>
                          )}
                          {item.clinics?.branch_label ? ` — ${item.clinics.branch_label}` : ''}{' · '}{resolveCanonicalArea(item.clinics?.area, item.clinics?.pincode).area} ({item.clinics?.pincode})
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

                      <div className="ticket-footer">
                        <div className="seat-dots-wrap">
                          <div className="seat-dots" aria-label={`${taken} of ${maxSeats} confirmed`}>
                            {Array.from({ length: maxSeats }).map((_, idx) => (
                              <span key={idx} className={`seat-dot ${idx < taken ? 'filled' : ''}`} />
                            ))}
                          </div>
                          <span className="small muted tabular">
                            {left > 0 ? `${left} of ${maxSeats} open` : 'Full'} · Confirmed after approval
                          </span>
                        </div>
                        <div className="ticket-cta-col">
                          <span className="price tabular">{formatINR(item.student_fee)}</span>
                          <button className="btn-primary btn-sm" disabled={left === 0 || item.isDemo} onClick={() => onApply(item)}>
                            {item.isDemo ? 'Preview Only' : left === 0 ? 'Full' : 'Reserve Seat'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          <PaginationBar page={page} totalItems={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
        </div>

        <aside className="cohorts-rail">
          <div className="panel-card rail-card">
            <div className="rail-head">
              <div>
                <span className="section-kicker dark">Observer Checklist</span>
                <h3>What You’ll Track</h3>
              </div>
              <ProgressRing value={goalsPct} size={54} stroke={5} />
            </div>
            <p className="muted small">Tick off clinical workflows you want to observe during your next batch.</p>
            <div className="rail-check-list">
              {OBSERVER_GOALS.map((g) => {
                const done = checkedGoals.includes(g);
                return (
                  <button key={g} type="button" className={`rail-check-item ${done ? 'done' : ''}`} onClick={() => toggleGoal(g)}>
                    <span className={`check-box ${done ? 'checked' : ''}`}>{done && <IconCheck size={12} />}</span>
                    <span>{g}</span>
                  </button>
                );
              })}
            </div>
            <div className="rail-btn-stack">
              <button className="btn-ghost btn-sm btn-block" onClick={() => setPrintMode('logbook')}>
                <IconPrinter size={14} /> Open Logbook Kit
              </button>
              <button className="btn-ghost btn-sm btn-block" onClick={() => setPrintMode('certificate')}>
                <IconAward size={14} /> Preview Certificate
              </button>
            </div>
          </div>

          <div className="panel-card rail-callout">
            <strong>Own a 2+ Chair Clinic?</strong>
            <p className="muted small">Host a weekend batch of 3–4 observers on your regular OPD schedule. Payouts stay hidden from students.</p>
            <button className="btn-primary btn-sm btn-block" onClick={onHostCohort}>Host a Batch</button>
          </div>
        </aside>
      </div>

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
                    <tr><th>#</th><th>Modern Private-Practice Case / Workflow</th><th>Observed</th><th>Key Takeaway / Notes</th><th>Doctor Sign</th></tr>
                  </thead>
                  <tbody>
                    {LOGBOOK_CASES.map((c, idx) => (
                      <tr key={c}><td>{idx + 1}</td><td>{c}</td><td className="check-col">☐</td><td></td><td></td></tr>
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
                  <p className="cert-scope">(Participation strictly restricted to observation &amp; case discussion per regulatory scope.)</p>
                  <div className="doc-sign-row" style={{ marginTop: 32 }}>
                    <div>Mentor Dentist &amp; Seal<br />_______________________</div>
                    <div>Program Coordinator<br />{APP_NAME}</div>
                  </div>
                </div>
              </div>
            )}

            <div className="modal-actions no-print">
              <button className="btn-primary" onClick={() => window.print()}><IconPrinter size={16} /> Print / Save as PDF</button>
              <button className="btn-ghost" onClick={() => setPrintMode(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
