import { useEffect, useState } from 'react';
import { supabase } from '../supabaseClient';
import {
  ASSISTED_HIRING_PLANS,
  EQUIPMENT_OPTIONS,
  PACKAGE_PRESETS,
  formatINR,
  normalizePhone,
} from '../config';
import { IconCheckCircle, IconPlus } from './Icons';
import { SectionBanner } from './UiPrimitives';

export default function MyClinicView({ user, myClinic, seatCounts = {}, monetizationReady, onClinicSaved, onListingCreated, notify }) {
  const [clinicName, setClinicName] = useState('');
  const [clinicAddress, setClinicAddress] = useState('');
  const [clinicMapsUrl, setClinicMapsUrl] = useState('');
  const [clinicPhone, setClinicPhone] = useState('');
  const [numChairs, setNumChairs] = useState(2);
  const [clinicEquipment, setClinicEquipment] = useState(['Rotary Endo', 'Zirconia / E-max']);
  const [acceptsObservers, setAcceptsObservers] = useState(true);
  const [acceptsMentees, setAcceptsMentees] = useState(false);

  const [newType, setNewType] = useState('cohort_2day');
  const [newSchedule, setNewSchedule] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newSalary, setNewSalary] = useState('');
  const [newMaxSeats, setNewMaxSeats] = useState(4);
  const [newCaseTags, setNewCaseTags] = useState(['Rotary Endo', 'Zirconia / E-max']);
  const [myListings, setMyListings] = useState([]);

  const [wantAssisted, setWantAssisted] = useState(false);
  const [assistedPlan, setAssistedPlan] = useState('hire_3500');

  useEffect(() => {
    if (myClinic?.id) loadMyListings(myClinic.id);
  }, [myClinic?.id]);

  async function loadMyListings(clinicId) {
    const { data } = await supabase
      .from('listings')
      .select('*')
      .eq('clinic_id', clinicId)
      .order('created_at', { ascending: false });
    if (data) setMyListings(data);
  }

  function toggleTag(tag, list, setter) {
    setter(list.includes(tag) ? list.filter((t) => t !== tag) : [...list, tag]);
  }

  async function handleCreateClinic(e) {
    e.preventDefault();
    const { data, error } = await supabase
      .from('clinics')
      .insert([
        {
          owner_id: user.id,
          clinic_name: clinicName.trim(),
          address: clinicAddress.trim(),
          area: user.area,
          pincode: user.pincode,
          phone: normalizePhone(clinicPhone || user.phone),
          google_maps_url: clinicMapsUrl.trim() || null,
          num_chairs: Number(numChairs) || 1,
          equipment_tags: clinicEquipment,
          accepts_observers: acceptsObservers,
          accepts_mentees: acceptsMentees,
          is_verified: false,
        },
      ])
      .select()
      .single();

    if (error) {
      notify(`Could not save clinic: ${error.message}`, 'error');
    } else {
      notify('Clinic profile submitted for verification!');
      onClinicSaved(data);
    }
  }

  async function handlePublishListing(e) {
    e.preventDefault();
    const preset = PACKAGE_PRESETS[newType];
    const { error } = await supabase.from('listings').insert([
      {
        clinic_id: myClinic.id,
        listing_type: newType,
        title: preset.label,
        description: newDesc.trim() || `${preset.label} hosted at ${myClinic.clinic_name}.`,
        eligible_roles: preset.roles,
        student_fee: preset.fee,
        clinic_payout: preset.payout,
        duration_days: preset.days,
        max_seats: preset.isJob ? 1 : Number(newMaxSeats) || 4,
        schedule_dates: newSchedule.trim() || null,
        case_tags: preset.isJob ? [] : newCaseTags,
        salary_info: preset.isJob ? newSalary.trim() || 'Discuss directly' : null,
        status: 'open',
      },
    ]);

    if (error) {
      notify(`Error publishing: ${error.message}`, 'error');
      return;
    }

    if (preset.isJob && wantAssisted && !monetizationReady) {
      notify('Job published live! Run supabase_migration_v3_monetization.sql to enable Assisted Hiring tracking.', 'error');
    } else if (preset.isJob && wantAssisted && monetizationReady) {
      const plan = ASSISTED_HIRING_PLANS[assistedPlan];
      await supabase.from('monetization_requests').insert([
        {
          request_type: 'assisted_hiring',
          profile_id: user.id,
          name: user.full_name,
          clinic_name: myClinic.clinic_name,
          phone: normalizePhone(myClinic.phone || user.phone),
          area: myClinic.area,
          plan_code: plan.code,
          amount: plan.amount,
          details: { role_needed: preset.label, salary_info: newSalary.trim() || null, source: 'publish_job_toggle' },
          status: 'pending',
        },
      ]);
      notify('Job live + Assisted Hiring request logged!');
    } else {
      notify('Listing published live!');
    }

    setNewDesc('');
    setNewSchedule('');
    setNewSalary('');
    setWantAssisted(false);
    await loadMyListings(myClinic.id);
    onListingCreated(preset.isJob ? 'jobs' : 'cohorts');
  }

  const step1Done = Boolean(myClinic);
  const step2Done = Boolean(myClinic?.is_verified);
  const step3Done = myListings.length > 0;

  return (
    <div className="section-stack tone-scope-emerald">
      <SectionBanner
        accent="emerald"
        motif="grid"
        kicker="Host Clinic Portal"
        title={myClinic ? myClinic.clinic_name : 'Set Up Your Host Clinic'}
        subtitle="Manage observer batches, host payouts & local dental hiring from one desk."
      />

      <div className="stepper-card">
        <div className={`stepper-step ${step1Done ? 'done' : 'active'}`}>
          <span className="step-num">{step1Done ? '✓' : '1'}</span>
          <div><strong>Clinic Profile</strong><small>{step1Done ? 'Submitted' : 'Add details below'}</small></div>
        </div>
        <div className="step-connector" />
        <div className={`stepper-step ${step2Done ? 'done' : step1Done ? 'active' : ''}`}>
          <span className="step-num">{step2Done ? '✓' : '2'}</span>
          <div><strong>Admin Verified</strong><small>{step2Done ? 'Verified opt-in' : 'Pending check'}</small></div>
        </div>
        <div className="step-connector" />
        <div className={`stepper-step ${step3Done ? 'done' : step1Done ? 'active' : ''}`}>
          <span className="step-num">{step3Done ? '✓' : '3'}</span>
          <div><strong>First Listing</strong><small>{step3Done ? `${myListings.length} published` : 'Publish batch/job'}</small></div>
        </div>
      </div>

      <div className="panel-card">
        {!myClinic ? (
          <form onSubmit={handleCreateClinic} className="form-stack">
            <div>
              <h2>Add Your Opt-In Clinic Profile</h2>
              <p className="muted">Host curated 3–4 observer batches or post free associate, MDS &amp; assistant openings.</p>
            </div>
            <div className="form-grid-2">
              <input placeholder="Clinic Name *" value={clinicName} onChange={(e) => setClinicName(e.target.value)} required />
              <input placeholder="Number of Chairs *" type="number" min="1" max="20" value={numChairs} onChange={(e) => setNumChairs(e.target.value)} required />
              <input className="span-2" placeholder="Full Clinic Address *" value={clinicAddress} onChange={(e) => setClinicAddress(e.target.value)} required />
              <input placeholder="Clinic WhatsApp (optional)" value={clinicPhone} onChange={(e) => setClinicPhone(e.target.value)} />
              <input placeholder="Google Maps Link (optional)" value={clinicMapsUrl} onChange={(e) => setClinicMapsUrl(e.target.value)} />
            </div>

            <label className="field-label">Modern Cases &amp; Equipment Available</label>
            <div className="chip-wrap">
              {EQUIPMENT_OPTIONS.map((tag) => (
                <button
                  type="button"
                  key={tag}
                  className={`chip ${clinicEquipment.includes(tag) ? 'chip-active' : ''}`}
                  onClick={() => toggleTag(tag, clinicEquipment, setClinicEquipment)}
                >
                  {tag}
                </button>
              ))}
            </div>

            <div className="checkbox-row">
              <label>
                <input type="checkbox" checked={acceptsObservers} onChange={(e) => setAcceptsObservers(e.target.checked)} />
                Open to hosting 3–4 observer batches
              </label>
              <label>
                <input type="checkbox" checked={acceptsMentees} onChange={(e) => setAcceptsMentees(e.target.checked)} />
                Open to registered BDS mentorships
              </label>
            </div>

            <button type="submit" className="btn-primary">Save Clinic Profile</button>
          </form>
        ) : (
          <div className="form-stack">
            <div className="panel-head-inline">
              <div>
                <h2>{myClinic.clinic_name}</h2>
                <p className="muted">
                  {myClinic.area} ({myClinic.pincode}) · {myClinic.num_chairs} Chairs ·{' '}
                  {myClinic.is_verified ? <span className="verified-inline"><IconCheckCircle size={13} /> Verified</span> : 'Verification Pending'}
                </p>
              </div>
            </div>

            <div className="payout-guide-box">
              <strong>Your Host Payout Schedule (Hidden from Students)</strong>
              <div className="payout-grid">
                <div><span>2-Day Intensive</span><strong>{formatINR(3500)}</strong><small>Flat for up to 4 observers</small></div>
                <div><span>7-Day Immersion</span><strong>{formatINR(5500)}</strong><small>Flat for up to 4 observers</small></div>
                <div><span>15-Day Mentorship</span><strong>{formatINR(3500)}</strong><small>Per registered mentee</small></div>
                <div><span>Job Listings</span><strong>Free</strong><small>No platform posting fee</small></div>
              </div>
              <small className="muted">Seats are reserved only after student UPI payment is approved. Payouts are settled directly after batch completion.</small>
            </div>

            <form onSubmit={handlePublishListing} className="form-stack publish-box">
              <h3>Publish a Cohort Batch or Job Opening</h3>
              <div className="form-grid-2">
                <select value={newType} onChange={(e) => setNewType(e.target.value)}>
                  <option value="cohort_2day">2-Day Weekend Intensive — Host payout {formatINR(3500)} flat (up to 4)</option>
                  <option value="cohort_7day">7-Day Immersion — Host payout {formatINR(5500)} flat (up to 4)</option>
                  <option value="mentorship">15-Day BDS Mentorship — Host payout {formatINR(3500)}/mentee</option>
                  <option value="job_associate">Hire BDS Associate (Free Listing)</option>
                  <option value="job_visiting_mds">Hire Visiting MDS Specialist (Free Listing)</option>
                  <option value="job_assistant">Hire Dental Assistant (Free Listing)</option>
                </select>
                <input
                  placeholder="Dates / Timings (e.g. Sat–Sun, Jan 10–11 · 10 AM–2 PM)"
                  value={newSchedule}
                  onChange={(e) => setNewSchedule(e.target.value)}
                />
                {PACKAGE_PRESETS[newType].isJob ? (
                  <input
                    placeholder="Pay / Case Split (e.g. ₹22k–₹28k/mo)"
                    value={newSalary}
                    onChange={(e) => setNewSalary(e.target.value)}
                  />
                ) : (
                  <input
                    type="number"
                    min="1"
                    max="6"
                    placeholder="Max Seats"
                    value={newMaxSeats}
                    onChange={(e) => setNewMaxSeats(e.target.value)}
                  />
                )}
                <input
                  placeholder="Expected cases or role details..."
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                />
              </div>

              {PACKAGE_PRESETS[newType].isJob ? (
                <div className="assisted-toggle-box">
                  <label className="inline-check">
                    <input type="checkbox" checked={wantAssisted} onChange={(e) => setWantAssisted(e.target.checked)} />
                    <span><strong>Optional:</strong> Request Assisted Hiring (pre-screened KSDC-verified candidates via WhatsApp)</span>
                  </label>
                  {wantAssisted && (
                    <select value={assistedPlan} onChange={(e) => setAssistedPlan(e.target.value)}>
                      <option value="hire_3500">Pay-on-Hire Placement — ₹3,500 (₹0 upfront)</option>
                      <option value="shortlist_999">Curated Shortlist — ₹999 (3–5 screened profiles)</option>
                    </select>
                  )}
                </div>
              ) : (
                <>
                  <label className="field-label">Highlight Case Mix</label>
                  <div className="chip-wrap">
                    {EQUIPMENT_OPTIONS.map((tag) => (
                      <button
                        type="button"
                        key={tag}
                        className={`chip ${newCaseTags.includes(tag) ? 'chip-active' : ''}`}
                        onClick={() => toggleTag(tag, newCaseTags, setNewCaseTags)}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </>
              )}

              <button type="submit" className="btn-primary">
                <IconPlus size={15} /> Publish Now
              </button>
            </form>
          </div>
        )}
      </div>

      {myClinic && myListings.length > 0 && (
        <div className="panel-card form-stack">
          <h3>My Published Listings &amp; Payouts</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Listing</th><th>Dates</th><th>Candidate Fee</th><th>Your Payout</th><th>Confirmed Seats</th><th>Status</th></tr>
              </thead>
              <tbody>
                {myListings.map((l) => {
                  const isJob = l.listing_type.startsWith('job_');
                  const confirmed = seatCounts[l.id] || 0;
                  return (
                    <tr key={l.id}>
                      <td><strong>{l.title}</strong></td>
                      <td className="small muted">{l.schedule_dates || 'TBA'}</td>
                      <td>{isJob ? 'Free' : formatINR(l.student_fee)}</td>
                      <td className="fee-strong">{isJob ? 'Free Listing' : formatINR(l.clinic_payout)}</td>
                      <td>{isJob ? '—' : `${confirmed} / ${l.max_seats || 4}`}</td>
                      <td><span className={`status-pill status-${l.status === 'open' ? 'approved' : 'pending'}`}>{l.status}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
