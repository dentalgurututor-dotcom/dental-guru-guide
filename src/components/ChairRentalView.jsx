import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../supabaseClient';
import { APP_NAME, ORGANIZER_WHATSAPP, RENTAL_TYPES, ROLE_LABELS, buildWhatsAppUrl, getBannerSrc, hasValidOrganizerWhatsApp } from '../config';
import {
  DEFAULT_RENTAL_TERMS,
  EXAMPLE_CHAIR_RENTALS,
  RENTAL_INCLUSIONS,
  RENTAL_NUANCES,
  RENTAL_PROCEDURE_CATEGORIES,
  formatRentalRate,
} from '../data/chairRentalData';
import { useDebounce } from '../utils/useDebounce';
import { useBookmarks } from '../utils/useBookmarks';
import { checkRateLimit, createIdempotencyKey, isMissingColumnError } from '../utils/appUtils';
import { buildDuplicateClinicNames, getClinicBranchHint, matchesLocationSearch, resolveCanonicalArea } from '../utils/locations';
import { getLocalTodayIso } from '../utils/batchDates';
import {
  IconAlertTriangle,
  IconBookmark,
  IconChair,
  IconCheckCircle,
  IconChevronDown,
  IconClock,
  IconFileText,
  IconLock,
  IconMapPin,
  IconPrinter,
  IconRefresh,
  IconSearch,
  IconShieldCheck,
  IconX,
} from './Icons';
import { EmptyState, HowItWorksStrip, PaginationBar, SectionBanner, SkeletonCardGrid } from './UiPrimitives';

export default function ChairRentalView({
  user,
  listings,
  loading,
  rentalReady,
  showSamples,
  onToggleSamples,
  geoQuery,
  onGeoQuery,
  onRefresh,
  onHostRental,
  notify,
}) {
  const [zoneFilter, setZoneFilter] = useState('All');
  const [unitFilter, setUnitFilter] = useState('all');
  const [incFilter, setIncFilter] = useState('');
  const [showNuances, setShowNuances] = useState(true);
  const [expandedTermsId, setExpandedTermsId] = useState(null);
  const [mouItem, setMouItem] = useState(null);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 6;

  // Booking Request Modal state (ZERO patient PII collected!)
  const [activeRental, setActiveRental] = useState(null);
  const [reqDate, setReqDate] = useState(() => getLocalTodayIso());
  const [reqSlot, setReqSlot] = useState('');
  const [reqProc, setReqProc] = useState(RENTAL_PROCEDURE_CATEGORIES[0]);
  const [reqNeedAssistant, setReqNeedAssistant] = useState(false);
  const [reqNote, setReqNote] = useState('');
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const bookmarks = useBookmarks('rentals', user?.id);
  const debouncedQuery = useDebounce(geoQuery, 300);

  const liveRentals = useMemo(
    () => listings.filter((l) => RENTAL_TYPES.includes(l.listing_type)),
    [listings]
  );
  const source = liveRentals.length > 0 ? liveRentals : showSamples ? EXAMPLE_CHAIR_RENTALS : [];
  const usingSamples = liveRentals.length === 0 && showSamples;

  const canBookChair = user?.role === 'bds' || user?.role === 'mds';
  const dupNames = useMemo(() => buildDuplicateClinicNames(source.map((r) => r.clinics || {})), [source]);

  const zones = useMemo(() => {
    const map = new Map();
    source.forEach((r) => {
      const res = resolveCanonicalArea(r.clinics?.area || 'Other', r.clinics?.pincode);
      const ex = map.get(res.canonicalKey);
      if (ex) ex.count += 1;
      else map.set(res.canonicalKey, { key: res.canonicalKey, name: res.area || 'Other', count: 1 });
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [source]);

  const filtered = useMemo(() => {
    const q = debouncedQuery.trim();
    return source.filter((item) => {
      const meta = item.rental_meta || {};
      const included = meta.included?.length ? meta.included : item.case_tags || [];
      const rArea = resolveCanonicalArea(item.clinics?.area || 'Other', item.clinics?.pincode);
      if (zoneFilter !== 'All' && rArea.canonicalKey !== zoneFilter) return false;
      if (unitFilter !== 'all' && (meta.billing_unit || 'hour') !== unitFilter) return false;
      if (incFilter && !included.includes(incFilter)) return false;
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
  }, [source, zoneFilter, unitFilter, incFilter, debouncedQuery]);

  useEffect(() => { setPage(1); }, [debouncedQuery, zoneFilter, unitFilter, incFilter]);
  const paged = useMemo(() => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [filtered, page]);

  function openRequestModal(item) {
    if (item.isDemo) return;
    if (!canBookChair) {
      notify('Only State Dental Council–registered BDS/MDS clinicians can request a chair rental.', 'error');
      return;
    }
    setActiveRental(item);
    setReqDate(getLocalTodayIso());
    setReqSlot('');
    setReqProc(RENTAL_PROCEDURE_CATEGORIES[0]);
    setReqNeedAssistant(false);
    setReqNote('');
    setAgreedTerms(false);
  }

  async function submitRentalRequest(e) {
    e.preventDefault();
    if (!activeRental || !user) return;
    if (!agreedTerms) {
      notify('Please confirm responsibility terms and no-patient-data check.', 'error');
      return;
    }
    const rl = checkRateLimit('chair_rental_req', 4, 60000);
    if (!rl.allowed) {
      notify(`Too many requests. Wait ${rl.retryAfterSec}s.`, 'error');
      return;
    }

    setSubmitting(true);
    const structuredNote = `CHAIR RENTAL | Date: ${reqDate} | Slot: ${reqSlot.trim()} | Procedure: ${reqProc} | Assistant Needed: ${reqNeedAssistant ? 'Yes' : 'No'}${reqNote.trim() ? ` | Notes: ${reqNote.trim()}` : ''}`;
    const row = {
      listing_id: activeRental.id,
      candidate_id: user.id,
      status: 'pending',
      note: structuredNote,
      idempotency_key: createIdempotencyKey(),
    };
    let { error } = await supabase.from('bookings_applications').insert([row]);
    if (error && isMissingColumnError(error, 'idempotency_key')) {
      const { idempotency_key, ...legacyRow } = row;
      ({ error } = await supabase.from('bookings_applications').insert([legacyRow]));
    }
    setSubmitting(false);
    if (error) {
      notify(`Request failed: ${error.message}`, 'error');
      return;
    }

    const summary = `Hi! Off-peak chair rental request via ${APP_NAME}. Chair: ${activeRental.title} at ${activeRental.clinics?.clinic_name} (${activeRental.clinics?.area}). Doctor: ${user.full_name} (${ROLE_LABELS[user.role]}, Reg: ${user.reg_number}). ${structuredNote}`;
    setActiveRental(null);
    notify('Chair request sent to host clinic inbox! Host contact unlocks once accepted.');
    if (hasValidOrganizerWhatsApp()) {
      const wa = buildWhatsAppUrl(ORGANIZER_WHATSAPP, summary);
      if (wa) window.open(wa, '_blank', 'noopener,noreferrer');
    }
    onRefresh();
  }

  return (
    <div className="section-stack">
      <SectionBanner
        accent="sky"
        illustration={getBannerSrc('chair-rental')}
        illustrationAlt="Empty dental chair available during off-peak hours with clock and MoU agreement"
        kicker="Pilot · 0% Commission · Direct Slot Rent"
        title="Off-Peak Dental Chair Rental"
        subtitle="For OMFS surgeons, implantologists & visiting dentists who have patients but need a clean operatory by the hour or half-day."
        actions={
          <>
            <button
              type="button"
              className="btn-banner-ghost btn-sm"
              onClick={() => setMouItem({ isBlank: true, title: 'Blank Chair-Rental Agreement (Template)', rental_meta: { terms: DEFAULT_RENTAL_TERMS, included: RENTAL_INCLUSIONS.slice(0, 3) } })}
            >
              <IconFileText size={14} /> MoU Template
            </button>
            <button type="button" className="btn-banner-primary btn-sm" onClick={onHostRental}>
              List Empty Chair
            </button>
          </>
        }
      />

      <HowItWorksStrip
        steps={[
          'Host clinics list idle mid-day hours with fixed slot rent, inclusions & T&Cs.',
          'Registered BDS/MDS doctors request a slot with procedure type (no patient PII).',
          'Host accepts in Applicant Inbox → WhatsApp unlocks + printable MoU slip.',
        ]}
        note="Pilot uses 0% commission — fixed rent is paid directly to the host clinic."
      />

      {!rentalReady && (
        <div className="banner banner-warn">
          <strong>SQL migration pending:</strong> Run <code>supabase_migration_v9_chair_rental.sql</code> in Supabase SQL Editor to publish and save live off-peak chair rentals.
        </div>
      )}

      <div className="panel-card nuances-panel">
        <button type="button" className="nuances-toggle" onClick={() => setShowNuances((v) => !v)}>
          <div className="inline-flex-gap">
            <IconShieldCheck size={17} style={{ color: '#0369a1' }} />
            <strong>5 Real-World Nuances to Check Before Renting or Hosting</strong>
          </div>
          <IconChevronDown size={16} style={{ transform: showNuances ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
        </button>
        {showNuances && (
          <div className="nuances-grid">
            {RENTAL_NUANCES.map((n, idx) => (
              <div key={n.title} className="nuance-item">
                <span className="nuance-num tabular">{idx + 1}</span>
                <div>
                  <strong>{n.title}</strong>
                  <p className="muted small">{n.detail}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {!canBookChair && (
        <div className="banner banner-warn">
          <strong>Verification Gate:</strong> You can browse setups and print the MoU template, but booking a chair for live patients requires a registered <strong>BDS or MDS</strong> account (interns &amp; assistants cannot book chair rentals).
        </div>
      )}

      {zones.length > 0 && (
        <div className="zone-strip">
          <button type="button" className={`zone-pill ${zoneFilter === 'All' ? 'active' : ''}`} onClick={() => setZoneFilter('All')}>
            <strong>All Zones</strong><span className="tabular">{source.length}</span>
          </button>
          {zones.map((z) => (
            <button key={z.key} type="button" className={`zone-pill ${zoneFilter === z.key ? 'active' : ''}`} onClick={() => setZoneFilter(zoneFilter === z.key ? 'All' : z.key)}>
              <strong>{z.name}</strong><span className="tabular">{z.count}</span>
            </button>
          ))}
        </div>
      )}

      <div className="filter-panel">
        <div className="search-row">
          <div className="search-input-wrap">
            <IconSearch size={16} />
            <input type="search" placeholder="Search area, pin code, clinic, or procedure setup..." value={geoQuery} onChange={(e) => onGeoQuery(e.target.value)} />
          </div>
          <select className="compact-select" value={unitFilter} onChange={(e) => setUnitFilter(e.target.value)}>
            <option value="all">Hourly &amp; Half-Day</option>
            <option value="hour">Per Hour Only</option>
            <option value="half_day">Half-Day Block Only</option>
          </select>
          <button className="btn-ghost" onClick={onRefresh} disabled={loading}><IconRefresh size={15} /></button>
        </div>
        <div className="chip-scroll">
          <button className={`chip ${incFilter === '' ? 'chip-active' : ''}`} onClick={() => setIncFilter('')}>Any Inclusion</button>
          {RENTAL_INCLUSIONS.map((inc) => (
            <button key={inc} className={`chip ${incFilter === inc ? 'chip-active' : ''}`} onClick={() => setIncFilter(incFilter === inc ? '' : inc)}>
              {inc}
            </button>
          ))}
        </div>
      </div>

      {usingSamples && (
        <div className="banner banner-info banner-flex">
          <span><strong>Example Preview:</strong> Sample chair-rental cards shown until verified clinics list off-peak slots.</span>
          <button className="btn-link" onClick={onToggleSamples}>Hide samples</button>
        </div>
      )}

      {loading && liveRentals.length === 0 ? (
        <SkeletonCardGrid count={2} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={IconChair}
          title="No off-peak chairs match"
          message="Verified clinics with idle mid-day operatories can publish hourly or half-day slots with 0% pilot commission."
          actionLabel="List an Off-Peak Chair"
          onAction={onHostRental}
        />
      ) : (
        <div className="rental-grid">
          {paged.map((item) => {
            const meta = item.rental_meta || {};
            const included = meta.included?.length ? meta.included : item.case_tags || [];
            const termsText = meta.terms || DEFAULT_RENTAL_TERMS;
            const clinic = item.clinics || {};
            const canonArea = resolveCanonicalArea(clinic.area, clinic.pincode).area;
            const normName = String(clinic.clinic_name || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
            const hasSameName = (dupNames.get(normName) || 0) > 1;
            const branchHint = clinic.branch_label || (hasSameName ? getClinicBranchHint(clinic) : '');
            const saved = bookmarks.isSaved(item.id);
            const termsOpen = expandedTermsId === item.id;

            return (
              <article key={item.id} className={`panel-card rental-card ${item.isDemo ? 'demo-card' : ''}`}>
                <div className="listing-top">
                  <div className="badge-row">
                    <span className="badge badge-sky">Off-Peak Chair</span>
                    {item.isDemo ? (
                      <span className="badge badge-sample">Example Preview</span>
                    ) : clinic.is_verified ? (
                      <span className="verified-pill"><IconCheckCircle size={11} /> Verified Host</span>
                    ) : (
                      <span className="badge badge-neutral">Host Review Pending</span>
                    )}
                  </div>
                  <div className="badge-row">
                    <span className="price tabular" style={{ color: '#0369a1' }}>{formatRentalRate(meta)}</span>
                    <button type="button" className={`icon-bookmark-btn ${saved ? 'saved' : ''}`} onClick={() => bookmarks.toggle(item.id)} title="Save chair">
                      <IconBookmark size={15} filled={saved} />
                    </button>
                  </div>
                </div>

                <h3>{item.title}</h3>
                <p className="meta-line">
                  <IconMapPin size={14} />
                  <span>
                    <strong>{clinic.clinic_name}</strong>{branchHint ? ` — ${branchHint}` : ''} · {canonArea} ({clinic.pincode})
                  </span>
                </p>
                <p className="schedule-line" style={{ color: '#0369a1' }}>
                  <IconClock size={14} /> {item.schedule_dates || 'Schedule agreed directly'}
                  {meta.buffer_mins ? ` · ${meta.buffer_mins} min sterilization buffer` : ''}
                </p>
                <p className="desc">{item.description}</p>

                {included.length > 0 && (
                  <div className="tag-row">
                    {included.map((inc) => <span key={inc} className="mini-tag">{inc}</span>)}
                  </div>
                )}

                <div className="rental-meta-row">
                  <button type="button" className="btn-link" onClick={() => setExpandedTermsId(termsOpen ? null : item.id)}>
                    {termsOpen ? 'Hide Host T&Cs' : 'View Host T&Cs & Liability Split'}
                  </button>
                  <button type="button" className="btn-link" onClick={() => setMouItem(item)}>
                    <IconFileText size={13} /> Print MoU
                  </button>
                </div>

                {termsOpen && <pre className="terms-preview-box">{termsText}</pre>}

                <div className="card-footer-row">
                  {item.isDemo ? (
                    <button type="button" className="btn-ghost btn-block" disabled>Sample Listing — Live Soon</button>
                  ) : !canBookChair ? (
                    <button type="button" className="btn-ghost btn-block" disabled><IconLock size={14} /> Registered BDS / MDS Only</button>
                  ) : (
                    <button type="button" className="btn-primary btn-block" style={{ background: '#0369a1' }} onClick={() => openRequestModal(item)}>
                      Request Slot (0% Fee)
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <PaginationBar page={page} totalItems={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} />

      {activeRental && (
        <div className="modal-backdrop" onClick={() => setActiveRental(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2>Request Off-Peak Chair Slot</h2>
              <button className="icon-close" onClick={() => setActiveRental(null)}><IconX size={18} /></button>
            </div>
            <p className="muted small" style={{ marginBottom: 10 }}>
              <strong>{activeRental.title}</strong> at {activeRental.clinics?.clinic_name} ({formatRentalRate(activeRental.rental_meta)})
            </p>
            <div className="banner banner-info" style={{ marginBottom: 12 }}>
              Do <strong>NOT</strong> enter any patient name, phone number, or photo below.
            </div>
            <form onSubmit={submitRentalRequest} className="form-stack">
              <div className="form-grid-2">
                <label className="input-group">
                  <span>Preferred Date *</span>
                  <input type="date" min={getLocalTodayIso()} value={reqDate} onChange={(e) => setReqDate(e.target.value)} required />
                </label>
                <label className="input-group">
                  <span>Time Window *</span>
                  <input placeholder="e.g. 12:00 PM – 2:00 PM" value={reqSlot} onChange={(e) => setReqSlot(e.target.value)} required />
                </label>
              </div>
              <label className="input-group">
                <span>Procedure Category *</span>
                <select value={reqProc} onChange={(e) => setReqProc(e.target.value)}>
                  {RENTAL_PROCEDURE_CATEGORIES.map((p) => <option key={p}>{p}</option>)}
                </select>
              </label>
              <label className="inline-check">
                <input type="checkbox" checked={reqNeedAssistant} onChange={(e) => setReqNeedAssistant(e.target.checked)} />
                <span>Need host clinic’s chairside assistant (confirm availability)</span>
              </label>
              <textarea rows="2" placeholder="Own motors/kits note or sterilization buffer timing..." value={reqNote} onChange={(e) => setReqNote(e.target.value)} />
              <label className="disclaimer-check">
                <input type="checkbox" checked={agreedTerms} onChange={(e) => setAgreedTerms(e.target.checked)} required />
                <span>
                  I confirm I hold an active BDS/MDS council registration, entered <strong>no patient PII</strong>, and will obtain informed consent &amp; manage post-op follow-up under my own name.
                </span>
              </label>
              <button type="submit" className="btn-primary btn-block" disabled={submitting} style={{ background: '#0369a1' }}>
                {submitting ? 'Sending Request...' : 'Send Request to Host Clinic'}
              </button>
            </form>
          </div>
        </div>
      )}

      {mouItem && (
        <div className="modal-backdrop" onClick={() => setMouItem(null)}>
          <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head no-print">
              <h2>Off-Peak Chair-Rental Agreement (MoU Template)</h2>
              <button className="icon-close" onClick={() => setMouItem(null)}><IconX size={18} /></button>
            </div>
            <div className="printable-area">
              <div className="doc-header">
                <div>
                  <span className="doc-kicker">{APP_NAME} · Non-Binding Operational Template</span>
                  <h3>Temporary Dental Chair-Use Slip (Off-Peak Hours)</h3>
                </div>
                <div className="doc-meta">Date: ________________<br />Slot: ________________</div>
              </div>
              <p className="doc-note">
                <IconAlertTriangle size={12} style={{ verticalAlign: -2, marginRight: 4 }} />
                Verify local statutory compliance (including Karnataka KPME / AERB &amp; indemnity cover) with your legal advisor before surgical use.
              </p>
              <table className="doc-table" style={{ marginBottom: 12 }}>
                <tbody>
                  <tr>
                    <td><strong>Host Clinic:</strong> {mouItem.clinics?.clinic_name || '______________________'}</td>
                    <td><strong>Branch / Area:</strong> {mouItem.clinics ? `${mouItem.clinics.branch_label ? `${mouItem.clinics.branch_label}, ` : ''}${mouItem.clinics.area} (${mouItem.clinics.pincode})` : '______________________'}</td>
                  </tr>
                  <tr>
                    <td><strong>Visiting Doctor &amp; Reg No.:</strong> {user?.reg_number && (user.role === 'bds' || user.role === 'mds') ? `${user.full_name} (${user.reg_number})` : '______________________'}</td>
                    <td><strong>Fixed Slot Rent:</strong> {mouItem.isBlank ? '₹ ________ / hr or half-day' : formatRentalRate(mouItem.rental_meta)}</td>
                  </tr>
                  <tr>
                    <td colSpan="2"><strong>Included Items:</strong> {(mouItem.rental_meta?.included || []).join(', ') || '☐ Chair + Suction  ☐ Autoclave  ☐ Assistant  ☐ Disposables/LA  ☐ RVG'}</td>
                  </tr>
                  <tr>
                    <td><strong>Off-Peak Window:</strong> {mouItem.schedule_dates || '______________________'}</td>
                    <td><strong>Sterilization Buffer:</strong> {mouItem.rental_meta?.buffer_mins || 30} min before/after</td>
                  </tr>
                </tbody>
              </table>
              <div className="mou-terms-body">
                <strong>Agreed Responsibility Split:</strong>
                <pre className="terms-preview-box" style={{ background: '#f8fafc', color: '#0f172a' }}>{mouItem.rental_meta?.terms || DEFAULT_RENTAL_TERMS}</pre>
              </div>
              <div className="doc-sign-row" style={{ marginTop: 26 }}>
                <div>Host Clinic Owner Sign &amp; Seal<br />___________________________</div>
                <div>Visiting Clinician Sign &amp; Reg No.<br />___________________________</div>
              </div>
            </div>
            <div className="modal-actions no-print">
              <button className="btn-primary" onClick={() => window.print()}><IconPrinter size={15} /> Print / Save PDF</button>
              <button className="btn-ghost" onClick={() => setMouItem(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
