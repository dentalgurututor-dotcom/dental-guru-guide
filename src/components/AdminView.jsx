import { useEffect, useMemo, useState } from 'react';
import { useDebounce } from '../utils/useDebounce';
import { checkRateLimit } from '../utils/appUtils';
import { getLatencyStats, getRecentLogs, logEvent } from '../utils/logger';
import { PaginationBar } from './UiPrimitives';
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
  circuitStatus,
  cacheSize,
  onResetCircuit,
  onClearCache,
  notify,
}) {
  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [subTab, setSubTab] = useState('bookings');
  const [revFilter, setRevFilter] = useState('all');
  const [adminSearch, setAdminSearch] = useState('');
  const [page, setPage] = useState(1);
  const [healthTick, setHealthTick] = useState(0);
  const PAGE_SIZE = 15;
  const debouncedSearch = useDebounce(adminSearch, 250);

  const [profiles, setProfiles] = useState([]);
  const [clinics, setClinics] = useState([]);
  const [listings, setListings] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [marketItems, setMarketItems] = useState([]);
  const [revRequests, setRevRequests] = useState([]);

  async function fetchAll() {
    const reqs = [
      supabase.from('profiles').select('id, role, full_name, email, phone, area, pincode, specialty, reg_number, is_verified, mobile_verified, created_at').order('created_at', { ascending: false }),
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
    const prev = profiles;
    setProfiles((list) => list.map((p) => (p.id === id ? { ...p, is_verified: !current } : p)));
    const { error } = await supabase.from('profiles').update({ is_verified: !current }).eq('id', id);
    if (error) {
      setProfiles(prev);
      notify(`Update error: ${error.message}`, 'error');
      return;
    }
    logEvent('info', 'admin.profile_verify', { targetId: id, verified: !current });
    onPublicRefresh();
  }

  async function toggleVerifyMobile(id, current) {
    const prev = profiles;
    setProfiles((list) => list.map((p) => (p.id === id ? { ...p, mobile_verified: !current } : p)));
    const { error } = await supabase.from('profiles').update({ mobile_verified: !current }).eq('id', id);
    if (error) {
      setProfiles(prev);
      notify('Run supabase_migration_v4_fixes.sql to enable mobile verification toggle.', 'error');
      return;
    }
    logEvent('info', 'admin.mobile_verify', { targetId: id, verified: !current });
    onPublicRefresh();
  }

  async function toggleVerifyClinic(id, current) {
    const prev = clinics;
    setClinics((list) => list.map((c) => (c.id === id ? { ...c, is_verified: !current } : c)));
    const { error } = await supabase.from('clinics').update({ is_verified: !current }).eq('id', id);
    if (error) {
      setClinics(prev);
      notify(`Clinic update error: ${error.message}`, 'error');
      return;
    }
    onPublicRefresh();
  }

  async function updateBookingStatus(id, status) {
    const prev = bookings;
    setBookings((list) => list.map((b) => (b.id === id ? { ...b, status } : b)));
    const { error } = await supabase.from('bookings_applications').update({ status }).eq('id', id);
    if (error) {
      setBookings(prev);
      notify(`Status error: ${error.message}`, 'error');
      return;
    }
    logEvent('info', 'admin.booking_status', { targetId: id, status });
    onPublicRefresh();
  }

  async function updateListingStatus(id, status) {
    const prev = listings;
    setListings((list) => list.map((l) => (l.id === id ? { ...l, status } : l)));
    const { error } = await supabase.from('listings').update({ status }).eq('id', id);
    if (error) {
      setListings(prev);
      notify(`Listing error: ${error.message}`, 'error');
      return;
    }
    onPublicRefresh();
  }

  function downloadJsonBackup() {
    const payload = {
      exportedAt: new Date().toISOString(),
      profiles,
      clinics,
      listings,
      bookings,
      questions,
      marketItems,
      monetizationRequests: revRequests,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dental-guru-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('JSON backup downloaded (password hashes excluded).');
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

  useEffect(() => { setPage(1); }, [subTab, revFilter, debouncedSearch]);

  const matchSearch = (fields) => {
    const q = debouncedSearch.trim().toLowerCase();
    if (!q) return true;
    return fields.some((f) => String(f || '').toLowerCase().includes(q));
  };

  const shownBookings = useMemo(
    () => bookings.filter((b) => matchSearch([b.profiles?.full_name, b.profiles?.phone, b.listings?.title, b.listings?.clinics?.clinic_name, b.status])),
    [bookings, debouncedSearch]
  );
  const shownProfiles = useMemo(
    () => profiles.filter((p) => matchSearch([p.full_name, p.email, p.phone, p.area, p.reg_number, p.role])),
    [profiles, debouncedSearch]
  );
  const shownClinics = useMemo(
    () => clinics.filter((c) => matchSearch([c.clinic_name, c.area, c.pincode, c.profiles?.full_name])),
    [clinics, debouncedSearch]
  );
  const shownListings = useMemo(
    () => listings.filter((l) => matchSearch([l.title, l.clinics?.clinic_name, l.clinics?.area, l.status])),
    [listings, debouncedSearch]
  );
  const shownRev = useMemo(
    () => filteredRev.filter((r) => matchSearch([r.name, r.clinic_name, r.phone, r.area, r.status])),
    [filteredRev, debouncedSearch]
  );
  const latency = useMemo(() => getLatencyStats(), [healthTick, unlocked, subTab, profiles.length, bookings.length]);
  const logs = useMemo(() => getRecentLogs(), [healthTick, unlocked, subTab]);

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
            const rl = checkRateLimit('admin_pin', 5, 60000);
            if (!rl.allowed) {
              notify(`Too many PIN attempts. Wait ${rl.retryAfterSec}s.`, 'error');
              return;
            }
            if (pinInput === ADMIN_PIN) {
              setUnlocked(true);
              logEvent('info', 'admin.unlocked');
              fetchAll();
            } else {
              logEvent('warn', 'admin.pin_failed');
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
        <button className={subTab === 'system' ? 'active' : ''} onClick={() => { setSubTab('system'); setHealthTick((t) => t + 1); }}>System Health</button>
      </div>
      {subTab !== 'system' && (
        <input
          type="search"
          placeholder="Search current admin tab (debounced)..."
          value={adminSearch}
          onChange={(e) => setAdminSearch(e.target.value)}
        />
      )}

      {subTab === 'bookings' && (
        <div className="form-stack">
          <p className="muted small">Seats are reserved only after status is set to <strong>Approved</strong>, <strong>Paid</strong>, or <strong>Completed</strong>.</p>
          <div className="table-wrap">
          <table>
            <thead><tr><th>Candidate</th><th>Opportunity</th><th>Fee</th><th>Status</th><th>WhatsApp</th></tr></thead>
            <tbody>
              {shownBookings.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((b) => {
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
          <PaginationBar page={page} totalItems={shownBookings.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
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
                    {shownRev.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((r) => {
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
              <PaginationBar page={page} totalItems={shownRev.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
            </>
          )}
        </div>
      )}

      {subTab === 'profiles' && (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Role</th><th>Phone</th><th>Mobile</th><th>Reg No.</th><th>Area</th><th>Profile</th></tr></thead>
            <tbody>
              {shownProfiles.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((p) => (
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

      {subTab === 'profiles' && <PaginationBar page={page} totalItems={shownProfiles.length} pageSize={PAGE_SIZE} onPageChange={setPage} />}

      {subTab === 'clinics' && (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Clinic</th><th>Owner</th><th>Area</th><th>Chairs</th><th>Verify</th></tr></thead>
            <tbody>
              {shownClinics.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((c) => (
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

      {subTab === 'clinics' && <PaginationBar page={page} totalItems={shownClinics.length} pageSize={PAGE_SIZE} onPageChange={setPage} />}

      {subTab === 'listings' && (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Title</th><th>Clinic</th><th>Fee / Payout</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {shownListings.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((l) => (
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

      {subTab === 'listings' && <PaginationBar page={page} totalItems={shownListings.length} pageSize={PAGE_SIZE} onPageChange={setPage} />}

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

      {subTab === 'system' && (
        <div className="form-stack">
          <div className="kpi-row">
            <div className="kpi-card kpi-dark">
              <span>API Latency (P50 / P95)</span>
              <strong className="tabular">{latency.p50Ms}ms / {latency.p95Ms}ms</strong>
              <small>{latency.sampleCount} samples · max {latency.maxMs}ms</small>
            </div>
            <div className="kpi-card kpi-emerald">
              <span>Reliability &amp; Circuit</span>
              <strong className="tabular">{circuitStatus?.state || 'CLOSED'}</strong>
              <small>{latency.totalRequests} reqs · {latency.errorRatePct}% err · {latency.totalTimeouts} timeouts</small>
            </div>
          </div>

          <div className="panel-head-inline">
            <span className="muted small">Client TTL Cache Entries: <strong>{cacheSize ?? 0}</strong></span>
            <div className="btn-group">
              <button className="btn-ghost btn-sm" onClick={() => { onClearCache?.(); setHealthTick((t) => t + 1); notify('Client cache cleared.'); }}>Clear Cache</button>
              <button className="btn-ghost btn-sm" onClick={() => { onResetCircuit?.(); setHealthTick((t) => t + 1); notify('Circuit breaker reset.'); }}>Reset Circuit</button>
              <button className="btn-primary btn-sm" onClick={downloadJsonBackup}><IconDownload size={14} /> JSON Backup</button>
            </div>
          </div>

          <div>
            <h3 style={{ margin: '6px 0 8px' }}>Recent Structured Logs (PII Masked)</h3>
            {logs.length === 0 ? (
              <p className="muted small">No events logged in this session yet.</p>
            ) : (
              <pre className="system-log-box">{logs.slice(0, 20).map((l) => JSON.stringify(l)).join('\n')}</pre>
            )}
          </div>
          <p className="muted small">
            Automatic daily database backups require Supabase Pro; use JSON Backup above anytime during your pilot.
          </p>
        </div>
      )}

    </div>
  );
}
