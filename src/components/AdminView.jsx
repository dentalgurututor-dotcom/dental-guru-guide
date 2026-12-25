import { useState } from 'react';
import { supabase } from '../supabaseClient';
import {
  ADMIN_PIN,
  APP_NAME,
  REQUEST_TYPE_LABELS,
  ROLE_LABELS,
  buildWhatsAppUrl,
  downloadCsv,
  formatINR,
} from '../config';
import {
  IconDownload,
  IconLock,
  IconRefresh,
  IconTrash,
  IconTrendingUp,
} from './Icons';

export default function AdminView({
  v2Ready,
  monetizationReady,
  showSamples,
  onToggleSamples,
  onPublicRefresh,
  notify,
}) {
  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [subTab, setSubTab] = useState('bookings');
  const [revFilter, setRevFilter] = useState('all');

  const [profiles, setProfiles] = useState([]);
  const [clinics, setClinics] = useState([]);
  const [listings, setListings] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [marketItems, setMarketItems] = useState([]);
  const [revRequests, setRevRequests] = useState([]);

  async function fetchAll() {
    const reqs = [
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('clinics').select('*, profiles(full_name, phone, reg_number)').order('created_at', { ascending: false }),
      supabase.from('listings').select('*, clinics(clinic_name, area, pincode)').order('created_at', { ascending: false }),
      supabase
        .from('bookings_applications')
        .select('*, listings(title, listing_type, student_fee, clinic_payout, clinics(clinic_name, area)), profiles(full_name, phone, role, reg_number, area)')
        .order('created_at', { ascending: false }),
    ];
    const [pRes, cRes, lRes, bRes] = await Promise.all(reqs);
    if (pRes.data) setProfiles(pRes.data);
    if (cRes.data) setClinics(cRes.data);
    if (lRes.data) setListings(lRes.data);
    if (bRes.data) setBookings(bRes.data);

    if (v2Ready) {
      const [qRes, mRes] = await Promise.all([
        supabase.from('mentor_questions').select('*').order('created_at', { ascending: false }),
        supabase.from('marketplace_items').select('*').order('created_at', { ascending: false }),
      ]);
      if (qRes.data) setQuestions(qRes.data);
      if (mRes.data) setMarketItems(mRes.data);
    }

    if (monetizationReady) {
      const rRes = await supabase
        .from('monetization_requests')
        .select('*')
        .order('created_at', { ascending: false });
      if (rRes.data) setRevRequests(rRes.data);
    }
  }

  async function toggleVerifyProfile(id, current) {
    const { error } = await supabase.from('profiles').update({ is_verified: !current }).eq('id', id);
    if (error) notify(`Update error: ${error.message}`, 'error');
    fetchAll();
    onPublicRefresh();
  }

  async function toggleVerifyMobile(id, current) {
    const { error } = await supabase.from('profiles').update({ mobile_verified: !current }).eq('id', id);
    if (error) {
      notify('Run supabase_migration_v4_fixes.sql to enable mobile verification toggle.', 'error');
      return;
    }
    fetchAll();
    onPublicRefresh();
  }

  async function toggleVerifyClinic(id, current) {
    await supabase.from('clinics').update({ is_verified: !current }).eq('id', id);
    fetchAll();
    onPublicRefresh();
  }

  async function updateBookingStatus(id, status) {
    await supabase.from('bookings_applications').update({ status }).eq('id', id);
    fetchAll();
    onPublicRefresh();
  }

  async function updateListingStatus(id, status) {
    await supabase.from('listings').update({ status }).eq('id', id);
    fetchAll();
    onPublicRefresh();
  }

  async function deleteListing(id) {
    if (!window.confirm('Delete this listing permanently?')) return;
    await supabase.from('listings').delete().eq('id', id);
    fetchAll();
    onPublicRefresh();
  }

  async function deleteQuestion(id) {
    if (!window.confirm('Delete this Q&A thread?')) return;
    await supabase.from('mentor_questions').delete().eq('id', id);
    fetchAll();
    onPublicRefresh();
  }

  async function deleteMarket(id) {
    if (!window.confirm('Delete this marketplace listing?')) return;
    await supabase.from('marketplace_items').delete().eq('id', id);
    fetchAll();
    onPublicRefresh();
  }

  async function updateRevStatus(id, status) {
    const { error } = await supabase.from('monetization_requests').update({ status }).eq('id', id);
    if (error) notify(`Update error: ${error.message}`, 'error');
    else notify(`Order marked ${status}.`);
    fetchAll();
  }

  async function deleteRev(id) {
    if (!window.confirm('Delete this revenue/lead record permanently?')) return;
    await supabase.from('monetization_requests').delete().eq('id', id);
    fetchAll();
  }

  const filteredRev = revFilter === 'all' ? revRequests : revRequests.filter((r) => r.request_type === revFilter);
  const revApprovedTotal = revRequests
    .filter((r) => ['approved', 'paid', 'completed'].includes(r.status))
    .reduce((acc, r) => acc + Number(r.amount || 0), 0);
  const revPendingCount = revRequests.filter((r) => r.status === 'pending').length;

  if (!unlocked) {
    return (
      <div className="panel-card pin-shell">
        <div className="pin-icon-wrap"><IconLock size={22} /></div>
        <h2>Admin Verification Console</h2>
        <p className="muted">Enter your private Admin PIN to verify doctors/clinics, approve Survival Pack unlocks, handle lab quotes &amp; hiring requests, and export CSVs.</p>
        <form
          className="search-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (pinInput === ADMIN_PIN) {
              setUnlocked(true);
              fetchAll();
            } else {
              notify('Incorrect Admin PIN', 'error');
            }
          }}
        >
          <input type="password" placeholder="Admin PIN" value={pinInput} onChange={(e) => setPinInput(e.target.value)} />
          <button type="submit" className="btn-primary">Unlock</button>
        </form>
        <p className="muted small">Note: Client-side PIN is strictly for pilot convenience. Move admin access behind Supabase Auth + RLS before public scale.</p>
      </div>
    );
  }

  return (
    <div className="panel-card form-stack">
      <div className="panel-head-inline">
        <div>
          <h2>Admin Console</h2>
          <p className="muted small">Preview Sample Cards: <strong>{showSamples ? 'Visible when empty' : 'Hidden'}</strong></p>
        </div>
        <div className="btn-group">
          <button className="btn-ghost btn-sm" onClick={onToggleSamples}>
            {showSamples ? 'Hide Samples' : 'Show Samples'}
          </button>
          <button
            className="btn-ghost btn-sm"
            onClick={() =>
              downloadCsv(
                'dental-guru-profiles.csv',
                ['Name', 'Email', 'Role', 'Phone', 'RegNo', 'Specialty', 'Area', 'Pincode', 'Verified'],
                profiles.map((p) => [p.full_name, p.email || '', p.role, p.phone, p.reg_number, p.specialty || '', p.area, p.pincode, p.is_verified])
              )
            }
          >
            <IconDownload size={14} /> Profiles CSV
          </button>
          <button
            className="btn-ghost btn-sm"
            onClick={() =>
              downloadCsv(
                'dental-guru-bookings.csv',
                ['Candidate', 'Role', 'Phone', 'Listing', 'Clinic', 'Fee', 'Status', 'Note'],
                bookings.map((b) => [
                  b.profiles?.full_name,
                  b.profiles?.role,
                  b.profiles?.phone,
                  b.listings?.title,
                  b.listings?.clinics?.clinic_name,
                  b.listings?.student_fee || 0,
                  b.status,
                  b.note || '',
                ])
              )
            }
          >
            <IconDownload size={14} /> Bookings CSV
          </button>
          {monetizationReady && (
            <button
              className="btn-ghost btn-sm"
              onClick={() =>
                downloadCsv(
                  'dental-guru-revenue.csv',
                  ['Type', 'Name', 'Clinic', 'Phone', 'Area', 'Plan', 'Amount', 'Status', 'Details'],
                  revRequests.map((r) => [
                    r.request_type,
                    r.name,
                    r.clinic_name || '',
                    r.phone,
                    r.area || '',
                    r.plan_code || '',
                    r.amount || 0,
                    r.status,
                    JSON.stringify(r.details || {}),
                  ])
                )
              }
            >
              <IconDownload size={14} /> Revenue CSV
            </button>
          )}
          <button className="btn-ghost btn-sm" onClick={fetchAll}>
            <IconRefresh size={14} />
          </button>
        </div>
      </div>

      <div className="subtabs">
        <button className={subTab === 'bookings' ? 'active' : ''} onClick={() => setSubTab('bookings')}>Bookings ({bookings.length})</button>
        <button className={subTab === 'revenue' ? 'active' : ''} onClick={() => setSubTab('revenue')}>
          <IconTrendingUp size={14} /> Revenue &amp; Leads ({revRequests.length})
        </button>
        <button className={subTab === 'profiles' ? 'active' : ''} onClick={() => setSubTab('profiles')}>Profiles ({profiles.length})</button>
        <button className={subTab === 'clinics' ? 'active' : ''} onClick={() => setSubTab('clinics')}>Clinics ({clinics.length})</button>
        <button className={subTab === 'listings' ? 'active' : ''} onClick={() => setSubTab('listings')}>Listings ({listings.length})</button>
        {v2Ready && <button className={subTab === 'mentor' ? 'active' : ''} onClick={() => setSubTab('mentor')}>Mentor Q&amp;A ({questions.length})</button>}
        {v2Ready && <button className={subTab === 'market' ? 'active' : ''} onClick={() => setSubTab('market')}>Market ({marketItems.length})</button>}
      </div>

      {subTab === 'bookings' && (
        <div className="form-stack">
          <p className="muted small">Seats are reserved only after status is set to <strong>Approved</strong>, <strong>Paid</strong>, or <strong>Completed</strong>.</p>
          <div className="table-wrap">
          <table>
            <thead><tr><th>Candidate</th><th>Opportunity</th><th>Fee</th><th>Status</th><th>WhatsApp</th></tr></thead>
            <tbody>
              {bookings.map((b) => {
                const wa = buildWhatsAppUrl(
                  b.profiles?.phone,
                  `Hi ${b.profiles?.full_name}, regarding your request for ${b.listings?.title} at ${b.listings?.clinics?.clinic_name} on ${APP_NAME}:`
                );
                return (
                  <tr key={b.id}>
                    <td><strong>{b.profiles?.full_name}</strong><div className="muted small">{b.profiles?.role} · {b.profiles?.phone}</div></td>
                    <td>{b.listings?.title}<div className="muted small">{b.listings?.clinics?.clinic_name}</div></td>
                    <td>{formatINR(b.listings?.student_fee)}</td>
                    <td>
                      <select value={b.status} onChange={(e) => updateBookingStatus(b.id, e.target.value)}>
                        <option value="pending">Pending</option>
                        <option value="approved">Approved</option>
                        <option value="paid">Paid</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </td>
                    <td>{wa && <a className="btn-ghost btn-sm" href={wa} target="_blank" rel="noopener noreferrer">Open</a>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {subTab === 'revenue' && (
        <div className="form-stack">
          {!monetizationReady ? (
            <div className="banner banner-warn">
              Run <code>supabase_migration_v3_monetization.sql</code> in Supabase SQL Editor to activate Revenue &amp; Leads tracking.
            </div>
          ) : (
            <>
              <div className="kpi-row">
                <div className="kpi-card kpi-emerald">
                  <span>Approved / Paid Value</span>
                  <strong>{formatINR(revApprovedTotal)}</strong>
                  <small>Excludes pending &amp; lab leads</small>
                </div>
                <div className="kpi-card kpi-dark">
                  <span>Pending Action</span>
                  <strong>{revPendingCount}</strong>
                  <small>{revRequests.length} total requests</small>
                </div>
              </div>

              <div className="chip-scroll">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'survival_pack', label: 'Survival Packs' },
                  { id: 'lab_quote', label: 'Lab Quotes' },
                  { id: 'assisted_hiring', label: 'Assisted Hiring' },
                ].map((f) => (
                  <button
                    key={f.id}
                    className={`chip ${revFilter === f.id ? 'chip-active' : ''}`}
                    onClick={() => setRevFilter(f.id)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Type</th>
                      <th>Contact</th>
                      <th>Details</th>
                      <th>Amount</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRev.map((r) => {
                      const detailStr =
                        r.request_type === 'lab_quote'
                          ? `${r.details?.monthly_volume || ''} · ${(r.details?.work_types || []).join(', ')}`
                          : r.request_type === 'assisted_hiring'
                            ? `${r.details?.role_needed || ''} ${r.details?.notes ? `— ${r.details.notes}` : ''}`
                            : 'Digital Survival Pack PDF Kit';
                      const waText =
                        r.request_type === 'survival_pack'
                          ? `Hi ${r.name}, thanks for requesting the Dental Guru Guide Survival Pack (₹${r.amount}). Once confirmed via UPI, I will mark your order approved so it unlocks instantly inside the app.`
                          : r.request_type === 'lab_quote'
                            ? `Hi ${r.name}, regarding your dental lab rate quote request (${r.details?.monthly_volume || ''}) on ${APP_NAME}:`
                            : `Hi ${r.name}, regarding your Assisted Hiring request for ${r.details?.role_needed || 'your clinic'} on ${APP_NAME}:`;
                      const wa = buildWhatsAppUrl(r.phone, waText);
                      return (
                        <tr key={r.id}>
                          <td><span className="badge badge-indigo">{REQUEST_TYPE_LABELS[r.request_type] || r.request_type}</span></td>
                          <td>
                            <strong>{r.name}</strong>
                            <div className="muted small">{r.clinic_name ? `${r.clinic_name} · ` : ''}{r.phone}</div>
                          </td>
                          <td className="small">{detailStr}{r.area ? <div className="muted">{r.area}</div> : null}</td>
                          <td>{r.amount > 0 ? formatINR(r.amount) : 'B2B Lead'}</td>
                          <td>
                            <select value={r.status} onChange={(e) => updateRevStatus(r.id, e.target.value)}>
                              <option value="pending">Pending</option>
                              <option value="approved">Approved</option>
                              <option value="paid">Paid</option>
                              <option value="completed">Completed</option>
                              <option value="cancelled">Cancelled</option>
                            </select>
                          </td>
                          <td>
                            <div className="btn-group">
                              {wa && <a className="btn-ghost btn-sm" href={wa} target="_blank" rel="noopener noreferrer">WA</a>}
                              <button className="btn-pending" onClick={() => deleteRev(r.id)}><IconTrash size={13} /></button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {subTab === 'profiles' && (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Role</th><th>Phone</th><th>Mobile</th><th>Reg No.</th><th>Area</th><th>Profile</th></tr></thead>
            <tbody>
              {profiles.map((p) => (
                <tr key={p.id}>
                  <td><strong>{p.full_name}</strong>{p.email && <div className="muted small">{p.email}</div>}{p.specialty && <div className="muted small">{p.specialty}</div>}</td>
                  <td>{ROLE_LABELS[p.role] || p.role}</td>
                  <td>{p.phone}</td>
                  <td>
                    <button
                      className={p.mobile_verified ? 'btn-verified' : 'btn-pending'}
                      onClick={() => toggleVerifyMobile(p.id, Boolean(p.mobile_verified))}
                    >
                      {p.mobile_verified ? 'Verified' : 'Verify'}
                    </button>
                  </td>
                  <td>{p.reg_number}</td>
                  <td>{p.area} ({p.pincode})</td>
                  <td>
                    <button className={p.is_verified ? 'btn-verified' : 'btn-pending'} onClick={() => toggleVerifyProfile(p.id, p.is_verified)}>
                      {p.is_verified ? 'Verified' : 'Approve'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'clinics' && (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Clinic</th><th>Owner</th><th>Area</th><th>Chairs</th><th>Verify</th></tr></thead>
            <tbody>
              {clinics.map((c) => (
                <tr key={c.id}>
                  <td><strong>{c.clinic_name}</strong></td>
                  <td>{c.profiles?.full_name}<div className="muted small">{c.profiles?.phone}</div></td>
                  <td>{c.area} ({c.pincode})</td>
                  <td>{c.num_chairs}</td>
                  <td>
                    <button className={c.is_verified ? 'btn-verified' : 'btn-pending'} onClick={() => toggleVerifyClinic(c.id, c.is_verified)}>
                      {c.is_verified ? 'Verified' : 'Verify'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'listings' && (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Title</th><th>Clinic</th><th>Fee / Payout</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {listings.map((l) => (
                <tr key={l.id}>
                  <td>{l.title}</td>
                  <td>{l.clinics?.clinic_name} ({l.clinics?.area})</td>
                  <td>{formatINR(l.student_fee)} / {formatINR(l.clinic_payout)}</td>
                  <td>
                    <select value={l.status} onChange={(e) => updateListingStatus(l.id, e.target.value)}>
                      <option value="open">Open</option>
                      <option value="filled">Filled</option>
                      <option value="closed">Closed</option>
                    </select>
                  </td>
                  <td><button className="btn-pending" onClick={() => deleteListing(l.id)}><IconTrash size={14} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'mentor' && v2Ready && (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Title</th><th>Category</th><th>Author</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {questions.map((q) => (
                <tr key={q.id}>
                  <td><strong>{q.title}</strong></td>
                  <td>{q.category}</td>
                  <td>{q.author_label}</td>
                  <td>{q.status}</td>
                  <td><button className="btn-pending" onClick={() => deleteQuestion(q.id)}><IconTrash size={14} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'market' && v2Ready && (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Item</th><th>Type</th><th>Price</th><th>Area</th><th></th></tr></thead>
            <tbody>
              {marketItems.map((m) => (
                <tr key={m.id}>
                  <td><strong>{m.title}</strong></td>
                  <td>{m.item_type}</td>
                  <td>{formatINR(m.price)}</td>
                  <td>{m.area}</td>
                  <td><button className="btn-pending" onClick={() => deleteMarket(m.id)}><IconTrash size={14} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
