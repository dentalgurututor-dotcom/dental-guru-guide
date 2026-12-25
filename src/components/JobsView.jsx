import { useEffect, useMemo, useState } from 'react';
import { useDebounce } from '../utils/useDebounce';
import { checkRateLimit, createIdempotencyKey, isMissingColumnError } from '../utils/appUtils';
import { PaginationBar, SkeletonCardGrid } from './UiPrimitives';
import { supabase } from '../supabaseClient';
import {
  APP_NAME,
  ASSISTED_HIRING_PLANS,
  JOB_TYPES,
  MDS_SPECIALTIES,
  ORGANIZER_WHATSAPP,
  buildWhatsAppUrl,
  formatINR,
  hasValidOrganizerWhatsApp,
  normalizePhone,
} from '../config';
import { EXAMPLE_CONSULTANTS, EXAMPLE_JOBS } from '../data/contentData';
import {
  IconAward,
  IconBriefcase,
  IconCheckCircle,
  IconClock,
  IconMapPin,
  IconMessageCircle,
  IconRefresh,
  IconSearch,
  IconTrendingUp,
  IconX,
} from './Icons';

export default function JobsView({
  user,
  listings,
  consultants,
  loading,
  monetizationReady,
  showSamples,
  onToggleSamples,
  geoQuery,
  onGeoQuery,
  onRefresh,
  onApply,
  onJoinAsMds,
  onPostJob,
  notify,
}) {
  const [subTab, setSubTab] = useState('jobs');
  const [roleFilter, setRoleFilter] = useState('all');
  const [specFilter, setSpecFilter] = useState('');
  const [jobsPage, setJobsPage] = useState(1);
  const [mdsPage, setMdsPage] = useState(1);
  const PAGE_SIZE = 9;
  const debouncedQuery = useDebounce(geoQuery, 300);

  // Assisted Hiring Modal state
  const [showHireModal, setShowHireModal] = useState(false);
  const [hirePlan, setHirePlan] = useState('hire_3500');
  const [hireRoleNeeded, setHireRoleNeeded] = useState('BDS Associate Dentist');
  const [hireName, setHireName] = useState(user?.full_name || '');
  const [hireClinic, setHireClinic] = useState('');
  const [hirePhone, setHirePhone] = useState(user?.phone || '');
  const [hireArea, setHireArea] = useState(user?.area || '');
  const [hireNotes, setHireNotes] = useState('');
  const [submittingHire, setSubmittingHire] = useState(false);

  const liveJobs = useMemo(
    () => listings.filter((l) => JOB_TYPES.includes(l.listing_type)),
    [listings]
  );

  const jobsSource = liveJobs.length > 0 ? liveJobs : showSamples ? EXAMPLE_JOBS : [];
  const jobsUsingSamples = liveJobs.length === 0 && showSamples;

  const filteredJobs = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    return jobsSource.filter((item) => {
      if (roleFilter !== 'all' && item.listing_type !== roleFilter) return false;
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
  }, [jobsSource, roleFilter, debouncedQuery]);

  const mdsSource = consultants.length > 0 ? consultants : showSamples ? EXAMPLE_CONSULTANTS : [];
  const mdsUsingSamples = consultants.length === 0 && showSamples;

  const filteredMds = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    return mdsSource.filter((c) => {
      if (specFilter && (c.specialty || '').toLowerCase() !== specFilter.toLowerCase()) return false;
      if (q) {
        const hit =
          c.full_name?.toLowerCase().includes(q) ||
          c.area?.toLowerCase().includes(q) ||
          c.pincode?.includes(q) ||
          c.specialty?.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [mdsSource, specFilter, debouncedQuery]);

  useEffect(() => { setJobsPage(1); setMdsPage(1); }, [debouncedQuery, roleFilter, specFilter]);
  const pagedJobs = useMemo(() => filteredJobs.slice((jobsPage - 1) * PAGE_SIZE, jobsPage * PAGE_SIZE), [filteredJobs, jobsPage]);
  const pagedMds = useMemo(() => filteredMds.slice((mdsPage - 1) * PAGE_SIZE, mdsPage * PAGE_SIZE), [filteredMds, mdsPage]);

  function isLocked(item) {
    if (user?.role !== 'student_intern') return false;
    return item.listing_type === 'job_associate' || item.listing_type === 'job_visiting_mds';
  }

  async function submitAssistedHiring(e) {
    e.preventDefault();
    if (!monetizationReady || !supabase) {
      notify('Run supabase_migration_v3_monetization.sql in Supabase SQL Editor first.', 'error');
      return;
    }
    const plan = ASSISTED_HIRING_PLANS[hirePlan];
    const cleanPhone = normalizePhone(hirePhone);
    const rl = checkRateLimit('assisted_hiring', 4, 60000);
    if (!rl.allowed) {
      notify(`Too many requests. Wait ${rl.retryAfterSec}s.`, 'error');
      return;
    }
    setSubmittingHire(true);
    const row = {
      request_type: 'assisted_hiring',
      profile_id: user?.id || null,
      name: hireName.trim(),
      clinic_name: hireClinic.trim() || null,
      phone: cleanPhone,
      area: hireArea.trim() || null,
      plan_code: plan.code,
      amount: plan.amount,
      idempotency_key: createIdempotencyKey(),
      details: {
        role_needed: hireRoleNeeded,
        notes: hireNotes.trim() || null,
      },
      status: 'pending',
    };
    let { error } = await supabase.from('monetization_requests').insert([row]);
    if (error && isMissingColumnError(error, 'idempotency_key')) {
      const { idempotency_key, ...legacyRow } = row;
      ({ error } = await supabase.from('monetization_requests').insert([legacyRow]));
    }
    setSubmittingHire(false);
    if (error) {
      notify(`Request error: ${error.message}`, 'error');
      return;
    }

    const msg = `Hi! Assisted Hiring request via ${APP_NAME}. Plan: ${plan.label}, Role: ${hireRoleNeeded}, Clinic: ${hireClinic.trim() || 'TBA'}, Area: ${hireArea.trim() || 'Bengaluru'}, Contact: ${hireName.trim()} (${cleanPhone}).${hireNotes.trim() ? ` Notes: ${hireNotes.trim()}` : ''}`;
    setShowHireModal(false);
    setHireNotes('');
    notify('Assisted Hiring request saved! We will send verified matches shortly.');
    if (hasValidOrganizerWhatsApp()) {
      const url = buildWhatsAppUrl(ORGANIZER_WHATSAPP, msg);
      if (url) window.open(url, '_blank', 'noopener,noreferrer');
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(msg).catch(() => {});
    }
  }

  return (
    <div className="section-stack">
      <div className="view-hero-bar">
        <div>
          <h2 className="view-title">Dental Jobs &amp; Visiting MDS Consultants</h2>
          <p className="muted">Basic job posts &amp; applications are free — optional Assisted Hiring saves screening time.</p>
        </div>
        <div className="btn-group">
          <button className="btn-ghost btn-sm" onClick={() => setShowHireModal(true)}>
            <IconTrendingUp size={15} /> Assisted Hiring
          </button>
          <button className="btn-ghost btn-sm" onClick={onJoinAsMds}>
            <IconAward size={15} /> Register as MDS
          </button>
          <button className="btn-primary btn-sm" onClick={onPostJob}>
            Post a Job (Free)
          </button>
        </div>
      </div>

      {/* Optional Assisted Hiring Value Strip */}
      <div className="assisted-banner">
        <div className="assisted-copy">
          <span className="badge badge-teal">Optional · For Busy Clinic Owners</span>
          <h3>Need pre-screened KSDC-verified candidates fast?</h3>
          <p>
            Skip cold messages — get a <strong>Curated Shortlist ({formatINR(999)})</strong> or choose <strong>Pay-on-Hire Placement ({formatINR(3500)}, ₹0 upfront)</strong>. Standard job postings stay free.
          </p>
        </div>
        <button className="btn-primary btn-sm" onClick={() => setShowHireModal(true)}>
          Request Shortlist
        </button>
      </div>

      <div className="subtabs">
        <button className={subTab === 'jobs' ? 'active' : ''} onClick={() => setSubTab('jobs')}>
          <IconBriefcase size={15} /> Open Roles ({filteredJobs.length})
        </button>
        <button className={subTab === 'consultants' ? 'active' : ''} onClick={() => setSubTab('consultants')}>
          <IconAward size={15} /> Visiting MDS Directory ({filteredMds.length})
        </button>
      </div>

      <div className="filter-panel">
        <div className="search-row">
          <div className="search-input-wrap">
            <IconSearch size={16} />
            <input
              type="search"
              placeholder={subTab === 'jobs' ? 'Search area, clinic, or role...' : 'Search specialty, area, or MDS name...'}
              value={geoQuery}
              onChange={(e) => onGeoQuery(e.target.value)}
            />
          </div>
          {subTab === 'jobs' && (
            <select className="compact-select" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
              <option value="all">All Roles</option>
              <option value="job_associate">BDS Associate</option>
              <option value="job_visiting_mds">Visiting MDS</option>
              <option value="job_assistant">Dental Assistant</option>
            </select>
          )}
          <button className="btn-ghost" onClick={onRefresh} disabled={loading}>
            <IconRefresh size={15} />
          </button>
        </div>

        {subTab === 'consultants' && (
          <div className="chip-scroll">
            <button className={`chip ${specFilter === '' ? 'chip-active' : ''}`} onClick={() => setSpecFilter('')}>
              All Specialties
            </button>
            {MDS_SPECIALTIES.map((s) => (
              <button
                key={s}
                className={`chip ${specFilter === s ? 'chip-active' : ''}`}
                onClick={() => setSpecFilter(specFilter === s ? '' : s)}
              >
                {s}
              </button>
            ))}
          </div>
        )}
      </div>

      {subTab === 'jobs' && (
        <>
          {jobsUsingSamples && (
            <div className="banner banner-info banner-flex">
              <span><strong>Example Preview Mode:</strong> Showing sample openings until real clinics post live vacancies.</span>
              <button className="btn-link" onClick={onToggleSamples}>Hide samples</button>
            </div>
          )}

          {user?.role === 'student_intern' && (
            <div className="banner banner-warn">
              <strong>Registration Notice:</strong> BDS Associate and Visiting MDS jobs require active State Dental Council registration. Dental Assistant roles or Observership cohorts remain open.
            </div>
          )}

          {loading && liveJobs.length === 0 ? (
            <SkeletonCardGrid count={4} />
          ) : (
          <div className="card-grid">
            {filteredJobs.length === 0 ? (
              <div className="empty-card">
                <IconBriefcase size={28} className="empty-icon" />
                <h3>No matching job listings</h3>
                <p className="muted">Verified clinics can post BDS Associate, Visiting MDS, and Dental Assistant openings for free.</p>
                <button className="btn-primary" onClick={onPostJob}>Post Opening</button>
              </div>
            ) : (
              pagedJobs.map((item) => {
                const locked = isLocked(item);
                const roleBadge =
                  item.listing_type === 'job_visiting_mds'
                    ? 'Visiting MDS'
                    : item.listing_type === 'job_assistant'
                      ? 'Assistant'
                      : 'BDS Associate';
                return (
                  <article key={item.id} className={`card listing-card ${item.isDemo ? 'demo-card' : ''}`}>
                    <div className="listing-top">
                      <div className="badge-row">
                        <span className="badge badge-blue">{roleBadge}</span>
                        {item.isDemo && <span className="badge badge-sample">Example Preview</span>}
                      </div>
                      <span className="price-free">{item.salary_info || 'Open Role'}</span>
                    </div>

                    <h3>{item.title}</h3>
                    <p className="meta-line">
                      <IconMapPin size={14} />
                      <span>
                        <strong>{item.clinics?.clinic_name}</strong>
                        {item.clinics?.is_verified && <span className="verified-inline"><IconCheckCircle size={13} /></span>}
                        {' · '}{item.clinics?.area} ({item.clinics?.pincode})
                      </span>
                    </p>
                    {item.schedule_dates && <p className="schedule-line"><IconClock size={14} /> {item.schedule_dates}</p>}
                    <p className="desc">{item.description}</p>

                    <button
                      className="btn-primary btn-block"
                      disabled={locked || item.isDemo}
                      onClick={() => onApply(item)}
                    >
                      {item.isDemo ? 'Sample Card — Live Soon' : locked ? 'Council Reg. Required' : 'Apply (Free)'}
                    </button>
                  </article>
                );
              })
            )}
          </div>
          )}
          <PaginationBar page={jobsPage} totalItems={filteredJobs.length} pageSize={PAGE_SIZE} onPageChange={setJobsPage} />
        </>
      )}

      {subTab === 'consultants' && (
        <>
          {mdsUsingSamples && (
            <div className="banner banner-info banner-flex">
              <span><strong>Example Preview Mode:</strong> Sample cards showing how registered MDS consultants appear for on-call bookings.</span>
              <button className="btn-link" onClick={onToggleSamples}>Hide samples</button>
            </div>
          )}

          {loading && consultants.length === 0 ? (
            <SkeletonCardGrid count={4} />
          ) : (
          <div className="card-grid">
            {filteredMds.length === 0 ? (
              <div className="empty-card">
                <IconAward size={28} className="empty-icon" />
                <h3>No MDS consultants listed yet</h3>
                <p className="muted">Are you an MDS specialist open for visiting cases in Bengaluru? Add your profile for free.</p>
                <button className="btn-primary" onClick={onJoinAsMds}>Register as Visiting MDS</button>
              </div>
            ) : (
              pagedMds.map((c) => {
                const waUrl = c.phone
                  ? buildWhatsAppUrl(c.phone, `Hi ${c.full_name}, I found your ${c.specialty || 'MDS'} consultant profile on Dental Guru Guide and would like to check visiting case availability.`)
                  : null;
                return (
                  <article key={c.id} className={`card listing-card ${c.isDemo ? 'demo-card' : ''}`}>
                    <div className="listing-top">
                      <div className="badge-row">
                        <span className="badge badge-indigo">{c.specialty || 'MDS Specialist'}</span>
                        {c.isDemo && <span className="badge badge-sample">Example Preview</span>}
                      </div>
                      {(c.mobile_verified || c.is_verified) ? (
                        <span className="verified-pill"><IconCheckCircle size={12} /> Mobile Verified</span>
                      ) : (
                        <span className="badge badge-neutral">Mobile Pending</span>
                      )}
                    </div>
                    <h3>{c.full_name}</h3>
                    <p className="meta-line">
                      <IconMapPin size={14} /> {c.area} ({c.pincode})
                      {c.experience_years ? ` · ${c.experience_years} yrs exp.` : ''}
                    </p>
                    {c.availability_days && (
                      <p className="schedule-line"><IconClock size={14} /> {c.availability_days}</p>
                    )}
                    <p className="desc">{c.bio || `Available for visiting ${c.specialty || 'specialist'} consultations across nearby clinics.`}</p>
                    {c.fee_note && <span className="mini-tag" style={{ alignSelf: 'flex-start' }}>{c.fee_note}</span>}
                    {c.isDemo ? (
                      <button className="btn-ghost btn-block" disabled>Sample Consultant Card</button>
                    ) : !(c.mobile_verified || c.is_verified) ? (
                      <button className="btn-ghost btn-block" disabled>Mobile Verification Pending</button>
                    ) : waUrl ? (
                      <a className="btn-primary btn-block" href={waUrl} target="_blank" rel="noopener noreferrer">
                        <IconMessageCircle size={15} /> Connect on WhatsApp
                      </a>
                    ) : (
                      <button className="btn-ghost btn-block" disabled>Contact Pending</button>
                    )}
                  </article>
                );
              })
            )}
          </div>
          )}
          <PaginationBar page={mdsPage} totalItems={filteredMds.length} pageSize={PAGE_SIZE} onPageChange={setMdsPage} />
        </>
      )}

      {/* Assisted Hiring Modal */}
      {showHireModal && (
        <div className="modal-backdrop" onClick={() => setShowHireModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2>Assisted Hiring / Placement</h2>
              <button className="icon-close" onClick={() => setShowHireModal(false)}><IconX size={18} /></button>
            </div>
            <form onSubmit={submitAssistedHiring} className="form-stack">
              <div className="plan-radio-stack">
                {Object.values(ASSISTED_HIRING_PLANS).map((p) => (
                  <button
                    type="button"
                    key={p.code}
                    className={`plan-option ${hirePlan === p.code ? 'selected' : ''}`}
                    onClick={() => setHirePlan(p.code)}
                  >
                    <div className="plan-opt-top">
                      <strong>{p.label}</strong>
                      <span className="price">{formatINR(p.amount)}</span>
                    </div>
                    <span>{p.summary}</span>
                  </button>
                ))}
              </div>

              <select value={hireRoleNeeded} onChange={(e) => setHireRoleNeeded(e.target.value)}>
                <option>BDS Associate Dentist</option>
                <option>Visiting MDS — Endodontics</option>
                <option>Visiting MDS — Prosthodontics</option>
                <option>Visiting MDS — Orthodontics</option>
                <option>Visiting MDS — Oral Surgery / Implant</option>
                <option>Dental Assistant</option>
              </select>

              <div className="form-grid-2">
                <input placeholder="Your Name *" value={hireName} onChange={(e) => setHireName(e.target.value)} required />
                <input placeholder="Clinic Name *" value={hireClinic} onChange={(e) => setHireClinic(e.target.value)} required />
              </div>
              <div className="form-grid-2">
                <input type="tel" placeholder="WhatsApp Number *" value={hirePhone} onChange={(e) => setHirePhone(e.target.value)} required />
                <input placeholder="Clinic Area *" value={hireArea} onChange={(e) => setHireArea(e.target.value)} required />
              </div>
              <textarea
                rows="2"
                placeholder="Timings, experience needed, expected pay / case split..."
                value={hireNotes}
                onChange={(e) => setHireNotes(e.target.value)}
              />
              <button type="submit" className="btn-primary btn-block" disabled={submittingHire}>
                {submittingHire ? 'Submitting...' : 'Request Assisted Hiring'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
