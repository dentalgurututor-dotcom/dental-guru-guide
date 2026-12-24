import { useEffect, useState } from 'react';
import { supabase } from '../supabaseClient';
import { EQUIPMENT_OPTIONS, PACKAGE_PRESETS, normalizePhone } from '../config';
import { IconCheckCircle, IconPlus } from './Icons';

export default function MyClinicView({ user, myClinic, initialListingType = 'cohort_2day', roster = [], onRefreshRoster, onClinicSaved, onListingCreated, notify }) {
  const [clinicName, setClinicName] = useState('');
  const [clinicAddress, setClinicAddress] = useState('');
  const [clinicMapsUrl, setClinicMapsUrl] = useState('');
  const [clinicPhone, setClinicPhone] = useState('');
  const [numChairs, setNumChairs] = useState(2);
  const [clinicEquipment, setClinicEquipment] = useState(['Rotary Endo', 'Zirconia / E-max']);
  const [acceptsObservers, setAcceptsObservers] = useState(true);
  const [acceptsMentees, setAcceptsMentees] = useState(false);

  const [newType, setNewType] = useState(initialListingType || 'cohort_2day');

  useEffect(() => {
    if (initialListingType) setNewType(initialListingType);
  }, [initialListingType]);
  const [newSchedule, setNewSchedule] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newSalary, setNewSalary] = useState('');
  const [newMaxSeats, setNewMaxSeats] = useState(4);
  const [newCaseTags, setNewCaseTags] = useState(['Rotary Endo', 'Zirconia / E-max']);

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
    } else {
      setNewDesc('');
      setNewSchedule('');
      setNewSalary('');
      notify('Listing published live!');
      onListingCreated(preset.isJob ? 'jobs' : 'cohorts');
    }
  }

  return (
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

          <form onSubmit={handlePublishListing} className="form-stack publish-box">
            <h3>Publish a Cohort Batch or Job Opening</h3>
            <div className="form-grid-2">
              <select value={newType} onChange={(e) => setNewType(e.target.value)}>
                <option value="cohort_2day">2-Day Weekend Intensive — Host payout ~₹3,500 flat (up to 4)</option>
                <option value="cohort_7day">7-Day Immersion — Host payout ~₹5,500 flat (up to 4)</option>
                <option value="mentorship">15-Day BDS Mentorship — Host payout ~₹3,500/mentee</option>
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

            {!PACKAGE_PRESETS[newType].isJob && (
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

          <div className="publish-box form-stack">
            <div className="panel-head-inline">
              <h3>Confirmed Attendee Roster ({roster.length})</h3>
              {onRefreshRoster && (
                <button type="button" className="btn-ghost btn-sm" onClick={onRefreshRoster}>Refresh</button>
              )}
            </div>
            {roster.length === 0 ? (
              <p className="muted small">No payment-verified attendees yet. Attendees appear here automatically once Admin marks them Paid or Completed.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Attendee</th><th>Role / Reg</th><th>Batch</th><th>Status</th></tr></thead>
                  <tbody>
                    {roster.map((r) => (
                      <tr key={r.id}>
                        <td><strong>{r.profiles?.full_name}</strong><div className="muted small">{r.profiles?.phone}</div></td>
                        <td>{r.profiles?.role}<div className="muted small">{r.profiles?.reg_number || '—'}</div></td>
                        <td>{r.listings?.title}<div className="muted small">{r.listings?.schedule_dates || 'TBA'}</div></td>
                        <td><span className={`status-pill status-${r.status}`}>{r.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
