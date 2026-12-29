import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../supabaseClient';
import {
  APP_NAME,
  ASSISTED_HIRING_PLANS,
  JOB_TYPES,
  MDS_SPECIALTIES,
  ORGANIZER_WHATSAPP,
  buildWhatsAppUrl,
  formatINR,
  getBannerSrc,
  hasValidOrganizerWhatsApp,
  normalizePhone,
} from '../config';
import { EXAMPLE_CONSULTANTS, EXAMPLE_JOBS } from '../data/contentData';
import { useDebounce } from '../utils/useDebounce';
import { useBookmarks } from '../utils/useBookmarks';
import { checkRateLimit, createIdempotencyKey, isMissingColumnError } from '../utils/appUtils';
import {
  IconAward,
  IconBookmark,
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
import { HowItWorksStrip, PaginationBar, SectionBanner, SkeletonCardGrid } from './UiPrimitives';
import AreaAutocomplete from './AreaAutocomplete';
import { matchesLocationSearch, resolveCanonicalArea } from '../utils/locations';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function detectAvailableDays(text = '') {
  const low = String(text).toLowerCase();
  if (low.includes('weekend')) return ['Sat', 'Sun'];
  if (low.includes('daily') || low.includes('all day')) return WEEKDAYS;
  return WEEKDAYS.filter((d) => low.includes(d.toLowerCase()));
}

function initials(name = '') {
  return String(name)
    .replace(/^Dr\.?\s*/i, '')
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0] || '')
    .join('')
    .toUpperCase() || 'MD';
}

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
  const [selectedJobId, setSelectedJobId] = useState(null);
  const [jobsPage, setJobsPage] = useState(1);
  const [mdsPage, setMdsPage] = useState(1);
  const PAGE_SIZE = 10;

  const [showHireModal, setShowHireModal] = useState(false);
  const [hirePlan, setHirePlan] = useState('hire_3500');
  const [hireRoleNeeded, setHireRoleNeeded] = useState('BDS Associate Dentist');
  const [hireName, setHireName] = useState(user?.full_name || '');
  const [hireClinic, setHireClinic] = useState('');
  const [hirePhone, setHirePhone] = useState(user?.phone || '');
  const [hireArea, setHireArea] = useState(user?.area || '');
  const [hireNotes, setHireNotes] = useState('');
  const [submittingHire, setSubmittingHire] = useState(false);

  const bookmarks = useBookmarks('jobs', user?.id);
  const debouncedQuery = useDebounce(geoQuery, 300);

  const liveJobs = useMemo(() => listings.filter((l) => JOB_TYPES.includes(l.listing_type)), [listings]);
  const jobsSource = liveJobs.length > 0 ? liveJobs : showSamples ? EXAMPLE_JOBS : [];
  const jobsUsingSamples = liveJobs.length === 0 && showSamples;

  const filteredJobs = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    return jobsSource.filter((item) => {
      if (roleFilter !== 'all' && item.listing_type !== roleFilter) return false;
      if (q && !matchesLocationSearch(q, { area: item.clinics?.area, pincode: item.clinics?.pincode, name: item.clinics?.clinic_name, address: item.clinics?.address, branchLabel: item.clinics?.branch_label, title: item.title })) return false;
      return true;
    });
  }, [jobsSource, roleFilter, debouncedQuery]);

  const mdsSource = consultants.length > 0 ? consultants : showSamples ? EXAMPLE_CONSULTANTS : [];
  const mdsUsingSamples = consultants.length === 0 && showSamples;

  const filteredMds = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    return mdsSource.filter((c) => {
      if (specFilter && (c.specialty || '').toLowerCase() !== specFilter.toLowerCase()) return false;
      if (q && !matchesLocationSearch(q, { area: c.area, pincode: c.pincode, name: c.full_name, title: c.specialty })) return false;
      return true;
    });
  }, [mdsSource, specFilter, debouncedQuery]);

  useEffect(() => { setJobsPage(1); setMdsPage(1); }, [debouncedQuery, roleFilter, specFilter]);
  const pagedJobs = useMemo(() => filteredJobs.slice((jobsPage - 1) * PAGE_SIZE, jobsPage * PAGE_SIZE), [filteredJobs, jobsPage]);
  const pagedMds = useMemo(() => filteredMds.slice((mdsPage - 1) * PAGE_SIZE, mdsPage * PAGE_SIZE), [filteredMds, mdsPage]);

  const activeJob = useMemo(() => pagedJobs.find((j) => j.id === selectedJobId) || pagedJobs[0] || null, [pagedJobs, selectedJobId]);

  function isLocked(item) {
    if (user?.role !== 'student_intern') return false;
    return item.listing_type === 'job_associate' || item.listing_type === 'job_visiting_mds';
  }

  function roleBadgeLabel(type) {
    if (type === 'job_visiting_mds') return 'Visiting MDS';
    if (type === 'job_assistant') return 'Assistant';
    return 'BDS Associate';
  }

  async function submitAssistedHiring(e) {
    e.preventDefault();
    if (!monetizationReady || !supabase) {
      notify('Run SQL migrations in Supabase SQL Editor first.', 'error');
      return;
    }
    const rl = checkRateLimit('assisted_hiring', 4, 60000);
    if (!rl.allowed) {
      notify(`Too many requests. Wait ${rl.retryAfterSec}s.`, 'error');
      return;
    }
    const plan = ASSISTED_HIRING_PLANS[hirePlan];
    const cleanPhone = normalizePhone(hirePhone);
    setSubmittingHire(true);
    const row = {
      request_type: 'assisted_hiring',
      profile_id: user?.id || null,
      name: hireName.trim(),
      clinic_name: hireClinic.trim() || null,
      phone: cleanPhone,
      area: resolveCanonicalArea(hireArea).area || null,
      plan_code: plan.code,
      amount: plan.amount,
      idempotency_key: createIdempotencyKey(),
      details: { role_needed: hireRoleNeeded, notes: hireNotes.trim() || null },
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
    <div className="section-stack tone-scope-blue">
      <SectionBanner
        accent="blue"
        illustration={getBannerSrc('jobs')}
        illustrationAlt="Dental job openings and visiting MDS availability calendar strip"
        kicker="Hiring & On-Call Desk"
        title="Dental Jobs & Visiting MDS Consultants"
        subtitle="Free associate, assistant & specialist postings — plus optional pre-screened shortlists."
        actions={
          <>
            <button className="btn-banner-ghost btn-sm" onClick={() => setShowHireModal(true)}>
              <IconTrendingUp size={15} /> Assisted Hiring
            </button>
            <button className="btn-banner-ghost btn-sm" onClick={onJoinAsMds}>
              <IconAward size={15} /> Register as MDS
            </button>
            <button className="btn-banner-primary btn-sm" onClick={onPostJob}>
              Post a Job (Free)
            </button>
          </>
        }
      />

      <HowItWorksStrip
        steps={[
          'Open Roles: click any job to view full clinic details and apply free.',
          'Visiting MDS: filter verified specialists by specialty & Mon–Sun days.',
          'Short on time? Clinics can request an optional Assisted Shortlist.',
        ]}
      />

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
              All Specialties ({mdsSource.length})
            </button>
            {MDS_SPECIALTIES.map((s) => {
              const cnt = mdsSource.filter((c) => (c.specialty || '').toLowerCase() === s.toLowerCase()).length;
              return (
                <button key={s} className={`chip ${specFilter === s ? 'chip-active' : ''}`} onClick={() => setSpecFilter(specFilter === s ? '' : s)}>
                  {s}{cnt > 0 ? ` (${cnt})` : ''}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {subTab === 'jobs' && (
        <>
          {jobsUsingSamples && (
            <div className="banner banner-info banner-flex">
              <span><strong>Example Preview:</strong> Showing sample openings until real clinics post live vacancies.</span>
              <button className="btn-link" onClick={onToggleSamples}>Hide samples</button>
            </div>
          )}

          {user?.role === 'student_intern' && (
            <div className="banner banner-warn">
              <strong>Registration Notice:</strong> BDS Associate and Visiting MDS jobs require active State Dental Council registration. Dental Assistant roles or Observership cohorts remain open.
            </div>
          )}

          {loading && liveJobs.length === 0 ? (
            <SkeletonCardGrid count={3} />
          ) : filteredJobs.length === 0 ? (
            <div className="empty-card">
              <IconBriefcase size={28} className="empty-icon" />
              <h3>No matching job listings</h3>
              <p className="muted">Verified clinics can post BDS Associate, Visiting MDS, and Dental Assistant openings for free.</p>
              <button className="btn-primary" onClick={onPostJob}>Post Opening</button>
            </div>
          ) : (
            <div className="master-detail-layout">
              <div className="job-list-col">
                {pagedJobs.map((item) => {
                  const selected = activeJob?.id === item.id;
                  const saved = bookmarks.isSaved(item.id);
                  return (
                    <button key={item.id} type="button" className={`job-row-card ${selected ? 'selected' : ''} ${item.isDemo ? 'demo-card' : ''}`} onClick={() => setSelectedJobId(item.id)}>
                      <div className="job-row-top">
                        <span className="badge badge-blue">{roleBadgeLabel(item.listing_type)}</span>
                        <span className="price-free small">{item.salary_info || 'Open'}</span>
                      </div>
                      <strong>{item.title}</strong>
                      <div className="muted small">
                        {item.clinics?.clinic_name}{item.clinics?.branch_label ? ` — ${item.clinics.branch_label}` : ''} · {resolveCanonicalArea(item.clinics?.area, item.clinics?.pincode).area}{saved && ' · ★ Saved'}
                      </div>
                    </button>
                  );
                })}
                <PaginationBar page={jobsPage} totalItems={filteredJobs.length} pageSize={PAGE_SIZE} onPageChange={setJobsPage} />
              </div>

              {activeJob && (
                <article className="panel-card job-detail-pane">
                  <div className="listing-top">
                    <div className="badge-row">
                      <span className="badge badge-blue">{roleBadgeLabel(activeJob.listing_type)}</span>
                      {activeJob.isDemo && <span className="badge badge-sample">Example Preview</span>}
                    </div>
                    <button type="button" className={`icon-bookmark-btn ${bookmarks.isSaved(activeJob.id) ? 'saved' : ''}`} onClick={() => bookmarks.toggle(activeJob.id)} title="Save job">
                      <IconBookmark size={16} filled={bookmarks.isSaved(activeJob.id)} />
                    </button>
                  </div>

                  <h2 className="detail-job-title">{activeJob.title}</h2>
                  <div className="detail-meta-grid">
                    <span><IconMapPin size={14} /> <strong>{activeJob.clinics?.clinic_name}{activeJob.clinics?.branch_label ? ` — ${activeJob.clinics.branch_label}` : ''}</strong>{activeJob.clinics?.is_verified && <span className="verified-inline"><IconCheckCircle size={13} /></span>} · {resolveCanonicalArea(activeJob.clinics?.area, activeJob.clinics?.pincode).area} ({activeJob.clinics?.pincode})</span>
                    {activeJob.schedule_dates && <span><IconClock size={14} /> {activeJob.schedule_dates}</span>}
                  </div>
                  <div className="detail-pay-pill">{activeJob.salary_info || 'Pay / Case Split: Discuss directly'}</div>
                  <p className="detail-desc">{activeJob.description}</p>

                  <button className="btn-primary btn-block" disabled={isLocked(activeJob) || activeJob.isDemo} onClick={() => onApply(activeJob)}>
                    {activeJob.isDemo ? 'Sample Card — Live Soon' : isLocked(activeJob) ? 'Council Reg. Required' : 'Apply Now (Free)'}
                  </button>

                  <div className="assisted-inline-card">
                    <div>
                      <strong>Hiring for your clinic?</strong>
                      <p className="muted small">Get a <strong>Curated Shortlist ({formatINR(999)})</strong> or <strong>Pay-on-Hire ({formatINR(3500)}, ₹0 upfront)</strong>.</p>
                    </div>
                    <button type="button" className="btn-ghost btn-sm" onClick={() => setShowHireModal(true)}>Request Shortlist</button>
                  </div>
                </article>
              )}
            </div>
          )}
        </>
      )}

      {subTab === 'consultants' && (
        <>
          {mdsUsingSamples && (
            <div className="banner banner-info banner-flex">
              <span><strong>Example Preview:</strong> Sample cards showing how verified visiting MDS specialists appear.</span>
              <button className="btn-link" onClick={onToggleSamples}>Hide samples</button>
            </div>
          )}

          {loading && consultants.length === 0 ? (
            <SkeletonCardGrid count={3} />
          ) : filteredMds.length === 0 ? (
            <div className="empty-card">
              <IconAward size={28} className="empty-icon" />
              <h3>No MDS consultants listed yet</h3>
              <p className="muted">Are you an MDS specialist open for visiting cases in Bengaluru? Add your profile for free.</p>
              <button className="btn-primary" onClick={onJoinAsMds}>Register as Visiting MDS</button>
            </div>
          ) : (
            <div className="specialist-stack">
              {pagedMds.map((c) => {
                const days = detectAvailableDays(c.availability_days);
                const waUrl = c.phone
                  ? buildWhatsAppUrl(c.phone, `Hi ${c.full_name}, I found your ${c.specialty || 'MDS'} consultant profile on Dental Guru Guide and would like to check visiting case availability.`)
                  : null;
                return (
                  <article key={c.id} className={`specialist-strip ${c.isDemo ? 'demo-card' : ''}`}>
                    <div className="spec-avatar">{initials(c.full_name)}</div>
                    <div className="spec-main">
                      <div className="badge-row">
                        <span className="badge badge-indigo">{c.specialty || 'MDS Specialist'}</span>
                        {c.isDemo && <span className="badge badge-sample">Example Preview</span>}
                        {(c.mobile_verified || c.is_verified) ? (
                          <span className="verified-pill"><IconCheckCircle size={12} /> Mobile Verified</span>
                        ) : (
                          <span className="badge badge-neutral">Mobile Pending</span>
                        )}
                      </div>
                      <h3>{c.full_name}</h3>
                      <p className="meta-line">
                        <IconMapPin size={14} /> {resolveCanonicalArea(c.area, c.pincode).area} ({c.pincode}){c.experience_years ? ` · ${c.experience_years} yrs exp.` : ''}
                      </p>
                      <p className="desc">{c.bio || `Available for visiting ${c.specialty || 'specialist'} consultations across nearby clinics.`}</p>
                      <div className="weekday-strip" aria-label="Availability days">
                        {WEEKDAYS.map((d) => (
                          <span key={d} className={`day-chip ${days.includes(d) ? 'active' : ''}`}>{d}</span>
                        ))}
                        {c.fee_note && <span className="mini-tag" style={{ marginLeft: 4 }}>{c.fee_note}</span>}
                      </div>
                    </div>
                    <div className="spec-action">
                      {c.isDemo ? (
                        <button className="btn-ghost btn-sm" disabled>Sample Card</button>
                      ) : !(c.mobile_verified || c.is_verified) ? (
                        <button className="btn-ghost btn-sm" disabled>Verification Pending</button>
                      ) : waUrl ? (
                        <a className="btn-primary btn-sm" href={waUrl} target="_blank" rel="noopener noreferrer">
                          <IconMessageCircle size={15} /> WhatsApp
                        </a>
                      ) : (
                        <button className="btn-ghost btn-sm" disabled>Contact Pending</button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          <PaginationBar page={mdsPage} totalItems={filteredMds.length} pageSize={PAGE_SIZE} onPageChange={setMdsPage} />
        </>
      )}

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
                  <button type="button" key={p.code} className={`plan-option ${hirePlan === p.code ? 'selected' : ''}`} onClick={() => setHirePlan(p.code)}>
                    <div className="plan-opt-top"><strong>{p.label}</strong><span className="price">{formatINR(p.amount)}</span></div>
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
                <AreaAutocomplete value={hireArea} onChange={setHireArea} placeholder="Clinic Area *" required />
              </div>
              <textarea rows="2" placeholder="Timings, experience needed, expected pay / case split..." value={hireNotes} onChange={(e) => setHireNotes(e.target.value)} />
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
