import { useEffect, useMemo, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../supabaseClient';
import { formatINR } from '../config';

const SPECIALTIES = ['Endo', 'Ortho', 'OMFS', 'Prostho'];
const NEIGHBORHOODS = [
  'HSR Sector 1',
  'HSR Sector 2',
  'HSR Sector 3',
  'HSR Sector 4',
  'HSR Sector 6',
  'HSR Sector 7',
  'Koramangala',
  'Indiranagar',
  'Bellandur',
  'BTM Layout',
  'JP Nagar',
  'Jayanagar',
  'Sarjapur Road',
  'Whitefield',
];

const DEFAULT_FORM = {
  case_title: '',
  specialty: 'Endo',
  area: 'HSR Sector 1',
  quoted_amount: '',
  split_pct: '50',
  selected_tier: 'better',
  preferred_window: '',
  notes: '',
};

export default function SpecialistDispatch({ user, myClinic, prefillCase, onClearPrefill, notify }) {
  const [cases, setCases] = useState([]);
  const [claimsByCase, setClaimsByCase] = useState({});
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [areaFilter, setAreaFilter] = useState('ALL');
  const [specialtyFilter, setSpecialtyFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('open');
  const [showForm, setShowForm] = useState(Boolean(prefillCase));
  const [form, setForm] = useState(DEFAULT_FORM);

  const [claimingCase, setClaimingCase] = useState(null);
  const [claimSlot, setClaimSlot] = useState('');
  const [claimNote, setClaimNote] = useState('');
  const [claimBusy, setClaimBusy] = useState(false);

  useEffect(() => {
    if (prefillCase) {
      setForm({
        case_title: prefillCase.case_title || '',
        specialty: SPECIALTIES.includes(prefillCase.specialty) ? prefillCase.specialty : 'Endo',
        area: prefillCase.area || myClinic?.area || 'HSR Sector 1',
        quoted_amount: prefillCase.quoted_amount ? String(prefillCase.quoted_amount) : '',
        split_pct: prefillCase.split_pct ? String(prefillCase.split_pct) : '50',
        selected_tier: prefillCase.selected_tier || 'better',
        preferred_window: '',
        notes: prefillCase.notes || '',
      });
      setShowForm(true);
    }
  }, [prefillCase, myClinic]);

  async function loadCases() {
    if (!isSupabaseConfigured) return;
    setLoading(true);
    try {
      const [caseRes, claimRes] = await Promise.all([
        supabase.from('pending_specialist_cases').select('*').order('created_at', { ascending: false }),
        supabase.from('specialist_claims').select('*').order('created_at', { ascending: false }),
      ]);

      if (caseRes.error) throw caseRes.error;
      setCases(caseRes.data || []);

      const grouped = {};
      if (!claimRes.error && Array.isArray(claimRes.data)) {
        claimRes.data.forEach((cl) => {
          if (!grouped[cl.case_id]) grouped[cl.case_id] = [];
          grouped[cl.case_id].push(cl);
        });
      }
      setClaimsByCase(grouped);
    } catch (err) {
      if (notify) notify(`Could not load dispatch board: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCases();
  }, []);

  async function handleCreateCase(e) {
    e.preventDefault();
    if (!form.case_title.trim() || !form.area.trim()) {
      if (notify) notify('Enter a case title and area.', 'error');
      return;
    }
    const quoted = Number(form.quoted_amount || 0);
    const split = Number(form.split_pct || 50);
    if (quoted < 0 || split < 0 || split > 100) {
      if (notify) notify('Check quoted amount and split percentage (0–100%).', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        clinic_id: myClinic?.id || null,
        created_by: user?.id || null,
        clinic_name: myClinic?.clinic_name || user?.full_name || 'Clinic',
        case_title: form.case_title.trim(),
        specialty: form.specialty,
        area: form.area.trim(),
        quoted_amount: quoted,
        split_pct: split,
        selected_tier: form.selected_tier || null,
        preferred_window: form.preferred_window.trim() || null,
        notes: form.notes.trim() || null,
        status: 'open',
      };

      const { error } = await supabase.from('pending_specialist_cases').insert([payload]);
      if (error) throw error;

      setForm(DEFAULT_FORM);
      setShowForm(false);
      if (onClearPrefill) onClearPrefill();
      if (notify) notify('Pending specialist case posted to the board.');
      await loadCases();
    } catch (err) {
      if (notify) notify(`Post failed: ${err.message}`, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmClaim(e) {
    e.preventDefault();
    if (!claimingCase || !user) return;
    setClaimBusy(true);
    try {
      const { error: claimErr } = await supabase.from('specialist_claims').insert([
        {
          case_id: claimingCase.id,
          specialist_id: user.id,
          specialist_name: user.full_name,
          specialist_phone: user.phone || null,
          proposed_slot: claimSlot.trim() || null,
          note: claimNote.trim() || null,
          status: 'claimed',
        },
      ]);
      if (claimErr) throw claimErr;

      const { error: updErr } = await supabase
        .from('pending_specialist_cases')
        .update({ status: 'claimed' })
        .eq('id', claimingCase.id);
      if (updErr) throw updErr;

      setClaimingCase(null);
      setClaimSlot('');
      setClaimNote('');
      if (notify) notify('Slot claimed! Use WhatsApp to coordinate exact timing.');
      await loadCases();
    } catch (err) {
      if (notify) notify(`Claim failed: ${err.message}`, 'error');
    } finally {
      setClaimBusy(false);
    }
  }

  async function handleStatusChange(caseId, nextStatus) {
    try {
      const { error } = await supabase
        .from('pending_specialist_cases')
        .update({ status: nextStatus })
        .eq('id', caseId);
      if (error) throw error;
      if (notify) notify(`Case marked as ${nextStatus}.`);
      await loadCases();
    } catch (err) {
      if (notify) notify(`Update failed: ${err.message}`, 'error');
    }
  }

  function handleWhatsAppCoordinate(caseItem, claim) {
    const estPayout = Math.round((Number(caseItem.quoted_amount || 0) * Number(caseItem.split_pct || 0)) / 100);
    const msg = [
      `Hi ${claim?.specialist_name || ''}, coordinating on the claimed MAIT Dispatch case:`,
      '',
      `*Case:* ${caseItem.case_title} (${caseItem.specialty})`,
      `*Clinic:* ${caseItem.clinic_name} — ${caseItem.area}`,
      `*Quote / Split:* ${formatINR(caseItem.quoted_amount)} · ${caseItem.split_pct}% (${formatINR(estPayout)})`,
      claim?.proposed_slot ? `*Proposed Slot:* ${claim.proposed_slot}` : '',
      claim?.note ? `*Note:* ${claim.note}` : '',
      '',
      'Please confirm if this slot works and share any equipment requirements.',
    ]
      .filter(Boolean)
      .join('\n');

    const digits = String(claim?.specialist_phone || '').replace(/\D/g, '');
    const waTarget = digits.length === 10 ? `91${digits}` : digits;
    const url = waTarget
      ? `https://wa.me/${waTarget}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;

    window.open(url, '_blank', 'noopener,noreferrer');
  }

  const areaCounts = useMemo(() => {
    const map = {};
    cases
      .filter((c) => c.status === 'open')
      .forEach((c) => {
        const key = c.area || 'Other';
        map[key] = (map[key] || 0) + 1;
      });
    return map;
  }, [cases]);

  const filteredCases = useMemo(
    () =>
      cases.filter((c) => {
        if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
        if (specialtyFilter !== 'ALL' && c.specialty !== specialtyFilter) return false;
        if (areaFilter !== 'ALL' && c.area !== areaFilter) return false;
        return true;
      }),
    [cases, statusFilter, specialtyFilter, areaFilter]
  );

  const groupedByArea = useMemo(() => {
    const groups = {};
    filteredCases.forEach((c) => {
      const key = c.area || 'Other';
      if (!groups[key]) groups[key] = [];
      groups[key].push(c);
    });
    return Object.entries(groups).sort((a, b) => b[1].length - a[1].length);
  }, [filteredCases]);

  const uniqueAreas = useMemo(() => {
    const set = new Set([...NEIGHBORHOODS, ...cases.map((c) => c.area).filter(Boolean)]);
    return Array.from(set);
  }, [cases]);

  return (
    <section className="panel-card" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <span className="pill-city" style={{ marginBottom: 6, display: 'inline-block' }}>Bengaluru Neighborhood Clusters</span>
          <h1 style={{ margin: 0 }}>Specialist Dispatch</h1>
          <p className="muted small" style={{ marginTop: 4 }}>
            Tag pending Endo, Ortho, OMFS, or Prostho cases so visiting MDS consultants can spot nearby clusters and claim slots.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn-ghost btn-sm" onClick={loadCases} disabled={loading}>
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
          <button
            type="button"
            className="btn-primary btn-sm"
            onClick={() => {
              if (showForm && onClearPrefill) onClearPrefill();
              setShowForm((prev) => !prev);
            }}
          >
            {showForm ? 'Close Form' : '+ Tag Pending Case'}
          </button>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreateCase}
          className="form-stack"
          style={{ padding: 16, borderRadius: 12, border: '1px solid var(--primary, #0f766e)', background: 'rgba(15, 118, 110, 0.04)' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0, fontSize: '1rem' }}>Post Pending Specialist Case</h3>
            {prefillCase && <span className="status-pill status-approved">Pre-filled from Case Closer</span>}
          </div>

          <input
            type="text"
            placeholder="Case Title (e.g. Lower 1st Molar RCT + Zirconia)"
            value={form.case_title}
            onChange={(e) => setForm({ ...form, case_title: e.target.value })}
            required
          />

          <div className="form-grid-2">
            <select value={form.specialty} onChange={(e) => setForm({ ...form, specialty: e.target.value })}>
              {SPECIALTIES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>

            <input
              list="dispatch-area-options"
              placeholder="Area (e.g. HSR Sector 1)"
              value={form.area}
              onChange={(e) => setForm({ ...form, area: e.target.value })}
              required
            />
            <datalist id="dispatch-area-options">
              {NEIGHBORHOODS.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </div>

          <div className="form-grid-2">
            <input
              type="number"
              min="0"
              placeholder="Quoted Amount (₹)"
              value={form.quoted_amount}
              onChange={(e) => setForm({ ...form, quoted_amount: e.target.value })}
              required
            />
            <input
              type="number"
              min="0"
              max="100"
              placeholder="Specialist Split (%)"
              value={form.split_pct}
              onChange={(e) => setForm({ ...form, split_pct: e.target.value })}
              required
            />
          </div>

          <input
            type="text"
            placeholder="Preferred Window (e.g. Sat 10 AM – 2 PM, or Weekdays evening)"
            value={form.preferred_window}
            onChange={(e) => setForm({ ...form, preferred_window: e.target.value })}
          />

          <textarea
            rows="2"
            placeholder="Clinical notes (radiograph available, sterilization ready, patient flexibility)..."
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <span className="muted small">
              Estimated specialist payout:{' '}
              <strong>
                {formatINR(Math.round((Number(form.quoted_amount || 0) * Number(form.split_pct || 0)) / 100))}
              </strong>
            </span>
            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? 'Posting...' : 'Post to Dispatch Board'}
            </button>
          </div>
        </form>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <button
          type="button"
          className={areaFilter === 'ALL' ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}
          onClick={() => setAreaFilter('ALL')}
        >
          All Areas ({Object.values(areaCounts).reduce((a, b) => a + b, 0)} open)
        </button>
        {Object.entries(areaCounts)
          .sort((a, b) => b[1] - a[1])
          .map(([areaName, count]) => (
            <button
              key={areaName}
              type="button"
              className={areaFilter === areaName ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}
              onClick={() => setAreaFilter(areaName)}
            >
              {areaName} ({count})
            </button>
          ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
        <select value={areaFilter} onChange={(e) => setAreaFilter(e.target.value)}>
          <option value="ALL">All Neighborhoods</option>
          {uniqueAreas.map((a) => (
            <option key={a} value={a}>{a}</option>
          ))}
        </select>

        <select value={specialtyFilter} onChange={(e) => setSpecialtyFilter(e.target.value)}>
          <option value="ALL">All Specialties</option>
          {SPECIALTIES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>

        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="open">Status: Open</option>
          <option value="claimed">Status: Claimed</option>
          <option value="completed">Status: Completed</option>
          <option value="ALL">Status: All</option>
        </select>
      </div>

      {groupedByArea.length === 0 ? (
        <div style={{ padding: 24, textAlign: 'center', borderRadius: 12, border: '1px dashed var(--border, #cbd5e1)' }}>
          <p className="muted" style={{ margin: 0 }}>
            No {statusFilter === 'ALL' ? '' : `${statusFilter} `}specialist cases match these filters yet.
          </p>
          <button type="button" className="btn-link" style={{ marginTop: 8 }} onClick={() => setShowForm(true)}>
            Post the first pending case
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {groupedByArea.map(([areaName, areaCases]) => (
            <div key={areaName} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--border, #e2e8f0)', paddingBottom: 6 }}>
                <h3 style={{ margin: 0, fontSize: '1.05rem' }}>{areaName}</h3>
                <span className="status-pill status-approved">
                  {areaCases.length} {areaCases.length === 1 ? 'case' : 'cases'}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
                {areaCases.map((c) => {
                  const estPayout = Math.round((Number(c.quoted_amount || 0) * Number(c.split_pct || 0)) / 100);
                  const caseClaims = claimsByCase[c.id] || [];
                  const primaryClaim = caseClaims[0] || null;
                  const isOwner = user?.id && c.created_by === user.id;

                  return (
                    <article
                      key={c.id}
                      style={{
                        padding: 16,
                        borderRadius: 12,
                        border: '1px solid var(--border, #cbd5e1)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <span className="status-pill status-approved">{c.specialty}</span>
                        <span className={`status-pill status-${c.status}`}>{c.status}</span>
                      </div>

                      <h4 style={{ margin: 0, fontSize: '1rem' }}>{c.case_title}</h4>
                      <div className="muted small">
                        {c.clinic_name} · {c.area}
                        {c.preferred_window ? ` · ${c.preferred_window}` : ''}
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem', marginTop: 2 }}>
                        <span>Quote: <strong>{formatINR(c.quoted_amount)}</strong></span>
                        <span>Split: <strong>{c.split_pct}% ({formatINR(estPayout)})</strong></span>
                      </div>

                      {c.notes && <p className="muted small" style={{ margin: 0 }}>{c.notes}</p>}

                      {primaryClaim && (
                        <div className="small" style={{ padding: '8px 10px', borderRadius: 8, background: 'rgba(15, 118, 110, 0.06)' }}>
                          Claimed by <strong>{primaryClaim.specialist_name}</strong>
                          {primaryClaim.proposed_slot ? ` · ${primaryClaim.proposed_slot}` : ''}
                        </div>
                      )}

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 'auto', paddingTop: 6 }}>
                        {c.status === 'open' && (
                          <button
                            type="button"
                            className="btn-primary btn-sm"
                            onClick={() => {
                              setClaimingCase(c);
                              setClaimSlot(c.preferred_window || '');
                              setClaimNote('');
                            }}
                          >
                            Claim Slot
                          </button>
                        )}
                        {primaryClaim && (
                          <button
                            type="button"
                            className="btn-primary btn-sm"
                            onClick={() => handleWhatsAppCoordinate(c, primaryClaim)}
                          >
                            WhatsApp Coordinate
                          </button>
                        )}
                        {c.status === 'claimed' && (
                          <button
                            type="button"
                            className="btn-ghost btn-sm"
                            onClick={() => handleStatusChange(c.id, 'completed')}
                          >
                            Mark Completed
                          </button>
                        )}
                        {isOwner && c.status !== 'open' && (
                          <button
                            type="button"
                            className="btn-ghost btn-sm"
                            onClick={() => handleStatusChange(c.id, 'open')}
                          >
                            Reopen
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {claimingCase && (
        <div className="modal-backdrop" onClick={() => setClaimingCase(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2>Claim Specialist Slot</h2>
              <button className="icon-close" onClick={() => setClaimingCase(null)}>×</button>
            </div>
            <p style={{ marginTop: 0 }}>
              <strong>{claimingCase.case_title}</strong> · {claimingCase.area} ({claimingCase.specialty})
            </p>
            <p className="muted small">
              Quote: {formatINR(claimingCase.quoted_amount)} · Split: {claimingCase.split_pct}% (
              {formatINR(Math.round((Number(claimingCase.quoted_amount || 0) * Number(claimingCase.split_pct || 0)) / 100))})
            </p>
            <form onSubmit={handleConfirmClaim} className="form-stack">
              <input
                type="text"
                placeholder="Proposed Slot (e.g. Saturday 11:00 AM)"
                value={claimSlot}
                onChange={(e) => setClaimSlot(e.target.value)}
                required
              />
              <textarea
                rows="2"
                placeholder="Optional note (e.g. bringing endomotor / implant kit)..."
                value={claimNote}
                onChange={(e) => setClaimNote(e.target.value)}
              />
              <button type="submit" className="btn-primary btn-block" disabled={claimBusy}>
                {claimBusy ? 'Claiming...' : 'Confirm Claim'}
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}