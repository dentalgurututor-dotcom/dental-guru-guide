import { useState } from 'react';
import { supabase } from '../supabaseClient';
import {
  ADMIN_PIN,
  APP_NAME,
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
} from './Icons';

export default function AdminView({ v2Ready, showSamples, onToggleSamples, onPublicRefresh, notify }) {
  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [subTab, setSubTab] = useState('bookings');

  const [profiles, setProfiles] = useState([]);
  const [clinics, setClinics] = useState([]);
  const [listings, setListings] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [marketItems, setMarketItems] = useState([]);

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
    if (v2Ready) {
      reqs.push(supabase.from('mentor_questions').select('*').order('created_at', { ascending: false }));
      reqs.push(supabase.from('marketplace_items').select('*').order('created_at', { ascending: false }));
    }
    const res = await Promise.all(reqs);
    if (res[0].data) setProfiles(res[0].data);
    if (res[1].data) setClinics(res[1].data);
    if (res[2].data) setListings(res[2].data);
    if (res[3].error) {
      notify(`Could not load bookings: ${res[3].error.message}`, 'error');
    } else if (res[3].data) {
      setBookings(res[3].data);
    }
    if (v2Ready && res[4]?.data) setQuestions(res[4].data);
    if (v2Ready && res[5]?.data) setMarketItems(res[5].data);
  }

  async function toggleVerifyProfile(id, current) {
    await supabase.from('profiles').update({ is_verified: !current }).eq('id', id);
    fetchAll();
    onPublicRefresh();
  }

  async function toggleVerifyClinic(id, current) {
    await supabase.from('clinics').update({ is_verified: !current }).eq('id', id);
    fetchAll();
    onPublicRefresh();
  }

  async function updateBookingStatus(id, status) {
    const payload = { status };
    if (status === 'paid') payload.payment_verified_at = new Date().toISOString();
    let res = await supabase.from('bookings_applications').update(payload).eq('id', id);
    // Fallback if payment_verified_at column doesn't exist yet
    if (res.error) {
      res = await supabase.from('bookings_applications').update({ status }).eq('id', id);
    }
    if (res.error) {
      notify(`Could not update status: ${res.error.message}`, 'error');
      return;
    }
    notify(`Status updated to ${status}.`);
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

  if (!unlocked) {
    return (
      <div className="panel-card pin-shell">
        <div className="pin-icon-wrap"><IconLock size={22} /></div>
        <h2>Admin Verification Console</h2>
        <p className="muted">Enter your private Admin PIN to verify doctors/clinics, manage cohorts, moderate Q&amp;A, and export CSVs.</p>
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
                ['Name', 'Role', 'Phone', 'RegNo', 'Specialty', 'Area', 'Pincode', 'Verified'],
                profiles.map((p) => [p.full_name, p.role, p.phone, p.reg_number, p.specialty || '', p.area, p.pincode, p.is_verified])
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
          <button className="btn-ghost btn-sm" onClick={fetchAll}>
            <IconRefresh size={14} />
          </button>
        </div>
      </div>

      <div className="subtabs">
        <button className={subTab === 'bookings' ? 'active' : ''} onClick={() => setSubTab('bookings')}>Bookings ({bookings.length})</button>
        <button className={subTab === 'profiles' ? 'active' : ''} onClick={() => setSubTab('profiles')}>Profiles ({profiles.length})</button>
        <button className={subTab === 'clinics' ? 'active' : ''} onClick={() => setSubTab('clinics')}>Clinics ({clinics.length})</button>
        <button className={subTab === 'listings' ? 'active' : ''} onClick={() => setSubTab('listings')}>Listings ({listings.length})</button>
        {v2Ready && <button className={subTab === 'mentor' ? 'active' : ''} onClick={() => setSubTab('mentor')}>Mentor Q&amp;A ({questions.length})</button>}
        {v2Ready && <button className={subTab === 'market' ? 'active' : ''} onClick={() => setSubTab('market')}>Market ({marketItems.length})</button>}
      </div>

      {subTab === 'bookings' && (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Candidate</th><th>Opportunity</th><th>Fee / UTR</th><th>Status</th><th>WhatsApp</th></tr></thead>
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
                    <td>{formatINR(b.listings?.student_fee)}{b.payment_ref && <div className="muted small">UTR: {b.payment_ref}</div>}</td>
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
      )}

      {subTab === 'profiles' && (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Role</th><th>Phone</th><th>Reg No.</th><th>Area</th><th>Verify</th></tr></thead>
            <tbody>
              {profiles.map((p) => (
                <tr key={p.id}>
                  <td><strong>{p.full_name}</strong>{p.specialty && <div className="muted small">{p.specialty}</div>}</td>
                  <td>{ROLE_LABELS[p.role] || p.role}</td>
                  <td>{p.phone}</td>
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
