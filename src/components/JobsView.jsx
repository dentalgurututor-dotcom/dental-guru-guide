import { useMemo, useState } from 'react';
import {
  JOB_TYPES,
  MDS_SPECIALTIES,
  buildWhatsAppUrl,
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
} from './Icons';

export default function JobsView({
  user,
  listings,
  consultants,
  loading,
  showSamples,
  onToggleSamples,
  geoQuery,
  onGeoQuery,
  onRefresh,
  onApply,
  onJoinAsMds,
  onPostJob,
}) {
  const [subTab, setSubTab] = useState('jobs'); // 'jobs' | 'consultants'
  const [roleFilter, setRoleFilter] = useState('all');
  const [specFilter, setSpecFilter] = useState('');

  const liveJobs = useMemo(
    () => listings.filter((l) => JOB_TYPES.includes(l.listing_type)),
    [listings]
  );

  const jobsSource = liveJobs.length > 0 ? liveJobs : showSamples ? EXAMPLE_JOBS : [];
  const jobsUsingSamples = liveJobs.length === 0 && showSamples;

  const filteredJobs = useMemo(() => {
    const q = geoQuery.trim().toLowerCase();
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
  }, [jobsSource, roleFilter, geoQuery]);

  const mdsSource = consultants.length > 0 ? consultants : showSamples ? EXAMPLE_CONSULTANTS : [];
  const mdsUsingSamples = consultants.length === 0 && showSamples;

  const filteredMds = useMemo(() => {
    const q = geoQuery.trim().toLowerCase();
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
  }, [mdsSource, specFilter, geoQuery]);

  function isLocked(item) {
    if (user?.role !== 'student_intern') return false;
    return item.listing_type === 'job_associate' || item.listing_type === 'job_visiting_mds';
  }

  return (
    <div className="section-stack">
      <div className="view-hero-bar">
        <div>
          <h2 className="view-title">Dental Jobs &amp; Visiting MDS Consultants</h2>
          <p className="muted">Free applications for BDS associates, dental assistants &amp; on-call MDS specialists.</p>
        </div>
        <div className="btn-group">
          <button className="btn-ghost btn-sm" onClick={onJoinAsMds}>
            <IconAward size={15} /> Register as MDS
          </button>
          <button className="btn-primary btn-sm" onClick={onPostJob}>
            Post a Job (Free)
          </button>
        </div>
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

          <div className="card-grid">
            {filteredJobs.length === 0 ? (
              <div className="empty-card">
                <IconBriefcase size={28} className="empty-icon" />
                <h3>No matching job listings</h3>
                <p className="muted">Verified clinics can post BDS Associate, Visiting MDS, and Dental Assistant openings for free.</p>
                <button className="btn-primary" onClick={onPostJob}>Post Opening</button>
              </div>
            ) : (
              filteredJobs.map((item) => {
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

          <div className="card-grid">
            {filteredMds.length === 0 ? (
              <div className="empty-card">
                <IconAward size={28} className="empty-icon" />
                <h3>No MDS consultants listed yet</h3>
                <p className="muted">Are you an MDS specialist open for visiting cases in Bengaluru? Add your profile for free.</p>
                <button className="btn-primary" onClick={onJoinAsMds}>Register as Visiting MDS</button>
              </div>
            ) : (
              filteredMds.map((c) => {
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
                      {c.is_verified && <span className="verified-pill"><IconCheckCircle size={12} /> Verified</span>}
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
        </>
      )}
    </div>
  );
}
