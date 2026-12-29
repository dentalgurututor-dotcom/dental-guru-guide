import { useEffect, useMemo, useState } from 'react';
import {
  buildWhatsAppUrl,
  downloadCsv,
  isValidIndianMobile,
  normalizePhone,
  todayIsoDate,
} from '../config';
import {
  CARTRIDGE_SIZES_ML,
  FOLLOWUP_VISIT_TYPES,
  LA_DRUGS,
  addDaysToIso,
  buildFollowUpMessage,
  calculateLaMaxDose,
} from '../utils/laDoseCalc';
import {
  IconAlertTriangle,
  IconBell,
  IconCheck,
  IconDownload,
  IconMessageCircle,
  IconPlus,
  IconSyringe,
  IconTrash,
} from './Icons';
import { EmptyState } from './UiPrimitives';

export function LaDoseCalculator() {
  const [drugId, setDrugId] = useState('lido_80k');
  const [weightKg, setWeightKg] = useState(65);
  const [cartridgeMl, setCartridgeMl] = useState(1.8);
  const [cardiacLimit, setCardiacLimit] = useState(false);
  const [plannedCarts, setPlannedCarts] = useState(2);

  const res = useMemo(
    () => calculateLaMaxDose({ drugId, weightKg, cartridgeMl, cardiacLimit }),
    [drugId, weightKg, cartridgeMl, cardiacLimit]
  );

  const plannedNum = Math.max(0, Number(plannedCarts || 0));
  const plannedMg = res ? Number((plannedNum * res.mgPerCartridge).toFixed(1)) : 0;
  const plannedEpi = res ? Number((plannedNum * res.epiUgPerCartridge).toFixed(1)) : 0;
  const overLimit = res ? plannedNum > res.exactMaxCartridges : false;
  const nearLimit = res ? !overLimit && plannedNum >= res.exactMaxCartridges * 0.8 : false;
  const gaugeMax = res ? Math.max(4, Math.ceil(Math.max(res.exactMaxCartridges, plannedNum) + 1)) : 10;

  return (
    <div className="calc-layout">
      <div className="panel-card form-stack">
        <div className="panel-head-inline">
          <h3><IconSyringe size={16} style={{ verticalAlign: -3, marginRight: 5 }} /> LA Dose Parameters</h3>
          <span className="badge badge-neutral">Zero Data Stored</span>
        </div>

        <label className="input-group">
          <span>Anesthetic Solution</span>
          <select value={drugId} onChange={(e) => setDrugId(e.target.value)}>
            {Object.values(LA_DRUGS).map((d) => (
              <option key={d.id} value={d.id}>{d.label}</option>
            ))}
          </select>
        </label>

        <label className="input-group">
          <span>Patient Weight: <strong>{weightKg} kg</strong></span>
          <div className="form-grid-2">
            <input
              type="number"
              min="8"
              max="150"
              step="1"
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
            />
            <input
              type="range"
              min="10"
              max="120"
              step="1"
              value={Math.min(120, Math.max(10, Number(weightKg || 10)))}
              onChange={(e) => setWeightKg(Number(e.target.value))}
              className="clean-slider"
            />
          </div>
        </label>

        <div>
          <span className="field-label">Cartridge Volume</span>
          <div className="lang-pills" style={{ marginTop: 6 }}>
            {CARTRIDGE_SIZES_ML.map((ml) => (
              <button
                key={ml}
                type="button"
                className={Number(cartridgeMl) === ml ? 'active' : ''}
                onClick={() => setCartridgeMl(ml)}
              >
                {ml} mL
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="field-label">Patient Adrenaline Limit</span>
          <div className="segment-toggle" style={{ marginTop: 6, width: '100%' }}>
            <button
              type="button"
              style={{ flex: 1 }}
              className={!cardiacLimit ? 'active' : ''}
              onClick={() => setCardiacLimit(false)}
            >
              Healthy (ASA I · 0.2 mg)
            </button>
            <button
              type="button"
              style={{ flex: 1 }}
              className={cardiacLimit ? 'active' : ''}
              onClick={() => setCardiacLimit(true)}
            >
              Cardiac (0.04 mg cap)
            </button>
          </div>
        </div>

        <label className="input-group">
          <span>Planned Cartridges to Check: <strong>{plannedCarts}</strong></span>
          <input
            type="range"
            min="0.5"
            max={Math.max(6, Math.ceil((res?.exactMaxCartridges || 6) + 2))}
            step="0.5"
            value={plannedCarts}
            onChange={(e) => setPlannedCarts(Number(e.target.value))}
            className="clean-slider"
          />
        </label>

        <p className="muted small">
          Clinician reference aid only — not a substitute for clinical judgment. Always cross-check hepatic/renal impairment, age, pregnancy, drug interactions, and manufacturer labels.
        </p>
      </div>

      <div className="calc-results-col">
        {res && (
          <>
            <div className="kpi-row">
              <div className="kpi-card kpi-emerald">
                <span>Max Whole Cartridges</span>
                <strong className="tabular">{res.safeWholeCartridges} cart.</strong>
                <small>Exact threshold: {res.exactMaxCartridges} ({res.maxVolumeMl} mL)</small>
              </div>
              <div className="kpi-card kpi-dark">
                <span>Max Drug Ceiling</span>
                <strong className="tabular">{res.maxDrugMg} mg</strong>
                <small>{res.mgPerCartridge} mg / cartridge · {res.limitingFactor}</small>
              </div>
            </div>

            <div className={`panel-card la-check-card ${overLimit ? 'la-danger' : nearLimit ? 'la-warn' : 'la-safe'}`}>
              <div className="panel-head-inline">
                <strong>
                  {overLimit ? 'Exceeds Reference Max Limit' : nearLimit ? 'Approaching Reference Max (>80%)' : 'Within Reference Ceiling'}
                </strong>
                <span className="badge badge-neutral tabular">
                  {plannedMg} mg{res.epiUgPerCartridge > 0 ? ` · ${plannedEpi} µg Epi` : ''}
                </span>
              </div>

              <div className="la-gauge-wrap">
                <div className="la-gauge-track">
                  <div
                    className={`la-gauge-fill ${overLimit ? 'over' : nearLimit ? 'near' : ''}`}
                    style={{ width: `${Math.min(100, (plannedNum / gaugeMax) * 100)}%` }}
                  />
                  <span
                    className="la-gauge-marker"
                    style={{ left: `${Math.min(100, (res.exactMaxCartridges / gaugeMax) * 100)}%` }}
                    title={`Max: ${res.exactMaxCartridges} cartridges`}
                  />
                </div>
                <div className="seat-labels tabular">
                  <span>0</span>
                  <span>Limit: {res.exactMaxCartridges}</span>
                  <span>{gaugeMax}</span>
                </div>
              </div>

              <div className="la-detail-grid">
                <div><span>By Weight ({res.drug.maxMgPerKg} mg/kg)</span><strong className="tabular">{res.maxByWeightMg} mg ({res.maxCartridgesByDrug} cart.)</strong></div>
                <div>
                  <span>By Adrenaline ({res.drug.epiLabel})</span>
                  <strong className="tabular">
                    {res.epiMaxUg !== null ? `${res.epiMaxUg} µg (${res.maxCartridgesByEpi} cart.)` : 'No adrenaline'}
                  </strong>
                </div>
              </div>

              {res.warnings.length > 0 && (
                <div className="la-warnings">
                  {res.warnings.map((w) => (
                    <div key={w} className="la-warn-line">
                      <IconAlertTriangle size={14} /> <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const FOLLOWUP_PREFIX = 'dgg_followup_local_v1_';
const FOLLOWUP_CLINIC_PREFIX = 'dgg_followup_clinic_v1_';

export function FollowUpQueue({ user, notify }) {
  const scope = user?.id || 'guest';
  const storageKey = `${FOLLOWUP_PREFIX}${scope}`;
  const clinicKey = `${FOLLOWUP_CLINIC_PREFIX}${scope}`;

  const [entries, setEntries] = useState(() => {
    try { return JSON.parse(localStorage.getItem(storageKey) || '[]'); } catch { return []; }
  });
  const [clinicName, setClinicName] = useState(() => {
    try { return localStorage.getItem(clinicKey) || ''; } catch { return ''; }
  });
  const [lang, setLang] = useState('en');
  const [filter, setFilter] = useState('due'); // 'due' | 'upcoming' | 'done' | 'all'

  const [pName, setPName] = useState('');
  const [pPhone, setPPhone] = useState('');
  const [visitType, setVisitType] = useState(FOLLOWUP_VISIT_TYPES[0].id);
  const [dueDate, setDueDate] = useState(() => addDaysToIso(todayIsoDate(), 1));

  useEffect(() => {
    try { setEntries(JSON.parse(localStorage.getItem(storageKey) || '[]')); } catch { setEntries([]); }
    try { setClinicName(localStorage.getItem(clinicKey) || ''); } catch { setClinicName(''); }
  }, [storageKey, clinicKey]);

  function persist(next) {
    setEntries(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch {}
  }

  function handleVisitTypeChange(nextType) {
    setVisitType(nextType);
    const meta = FOLLOWUP_VISIT_TYPES.find((v) => v.id === nextType);
    if (meta) setDueDate(addDaysToIso(todayIsoDate(), meta.offsetDays));
  }

  function addEntry(e) {
    e.preventDefault();
    const cleanPhone = normalizePhone(pPhone);
    if (!isValidIndianMobile(cleanPhone)) {
      notify('Enter a valid 10-digit WhatsApp mobile number.', 'error');
      return;
    }
    const row = {
      id: `fu_${Date.now()}`,
      name: pName.trim(),
      phone: cleanPhone,
      visitType,
      dueDate,
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    persist([row, ...entries]);
    setPName('');
    setPPhone('');
    notify('Follow-up saved locally on this device.');
  }

  function toggleDone(id) {
    persist(entries.map((r) => (r.id === id ? { ...r, status: r.status === 'done' ? 'open' : 'done' } : r)));
  }

  function deleteEntry(id) {
    persist(entries.filter((r) => r.id !== id));
  }

  function clearDone() {
    if (!window.confirm('Clear all completed follow-ups from this device?')) return;
    persist(entries.filter((r) => r.status !== 'done'));
  }

  const today = todayIsoDate();
  const dueCount = entries.filter((e) => e.status === 'open' && e.dueDate <= today).length;
  const upcomingCount = entries.filter((e) => e.status === 'open' && e.dueDate > today).length;

  const shown = useMemo(() => {
    const list = entries.filter((e) => {
      if (filter === 'due') return e.status === 'open' && e.dueDate <= today;
      if (filter === 'upcoming') return e.status === 'open' && e.dueDate > today;
      if (filter === 'done') return e.status === 'done';
      return true;
    });
    return [...list].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [entries, filter, today]);

  return (
    <div className="section-stack">
      <div className="banner banner-info">
        <strong>Browser-Only Utility (Not a Cloud CRM):</strong> Reminders stay strictly in this device’s browser storage — no patient phone numbers are uploaded to MAIT Medical AI Tech servers. Use first name or file reference only.
      </div>

      <div className="kpi-row">
        <div className="kpi-card kpi-dark">
          <span><IconBell size={15} /> Due Today / Overdue</span>
          <strong className="tabular">{dueCount}</strong>
          <small>Ready for one-tap WhatsApp check-in</small>
        </div>
        <div className="kpi-card kpi-emerald">
          <span>Upcoming</span>
          <strong className="tabular">{upcomingCount}</strong>
          <small>{entries.length} total local entries</small>
        </div>
      </div>

      <form onSubmit={addEntry} className="panel-card form-stack">
        <div className="panel-head-inline">
          <h3>Add Follow-Up / Recall Reminder</h3>
          <div className="lang-pills">
            <button type="button" className={lang === 'en' ? 'active' : ''} onClick={() => setLang('en')}>English</button>
            <button type="button" className={lang === 'kn' ? 'active' : ''} onClick={() => setLang('kn')}>ಕನ್ನಡ</button>
            <button type="button" className={lang === 'hi' ? 'active' : ''} onClick={() => setLang('hi')}>हिन्दी</button>
          </div>
        </div>
        <div className="form-grid-2">
          <input
            placeholder="Patient First Name / Case Ref *"
            value={pName}
            onChange={(e) => setPName(e.target.value)}
            required
          />
          <input
            type="tel"
            placeholder="10-digit WhatsApp Number *"
            value={pPhone}
            onChange={(e) => setPPhone(e.target.value)}
            required
          />
          <select value={visitType} onChange={(e) => handleVisitTypeChange(e.target.value)}>
            {FOLLOWUP_VISIT_TYPES.map((v) => (
              <option key={v.id} value={v.id}>{v.label} (+{v.offsetDays}d)</option>
            ))}
          </select>
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
        </div>
        <div className="form-grid-2">
          <input
            placeholder="Clinic Name for WhatsApp Message (optional)"
            value={clinicName}
            onChange={(e) => {
              setClinicName(e.target.value);
              try { localStorage.setItem(clinicKey, e.target.value); } catch {}
            }}
          />
          <button type="submit" className="btn-primary">
            <IconPlus size={15} /> Add to Queue
          </button>
        </div>
      </form>

      <div className="panel-card form-stack">
        <div className="panel-head-inline">
          <div className="lang-pills">
            <button type="button" className={filter === 'due' ? 'active' : ''} onClick={() => setFilter('due')}>Due ({dueCount})</button>
            <button type="button" className={filter === 'upcoming' ? 'active' : ''} onClick={() => setFilter('upcoming')}>Upcoming ({upcomingCount})</button>
            <button type="button" className={filter === 'done' ? 'active' : ''} onClick={() => setFilter('done')}>Done</button>
            <button type="button" className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>All ({entries.length})</button>
          </div>
          <div className="btn-group">
            {entries.length > 0 && (
              <button
                type="button"
                className="btn-ghost btn-sm"
                onClick={() =>
                  downloadCsv(
                    'clinic-followups-local.csv',
                    ['Name/Ref', 'Phone', 'VisitType', 'DueDate', 'Status'],
                    entries.map((r) => [r.name, r.phone, r.visitType, r.dueDate, r.status])
                  )
                }
              >
                <IconDownload size={14} /> CSV
              </button>
            )}
            {entries.some((e) => e.status === 'done') && (
              <button type="button" className="btn-ghost btn-sm" onClick={clearDone}>Clear Done</button>
            )}
          </div>
        </div>

        {shown.length === 0 ? (
          <EmptyState
            icon={IconBell}
            title="Queue is clear"
            message={filter === 'due' ? 'No follow-ups due today or overdue.' : 'Add a post-op check or 6-month recall above.'}
          />
        ) : (
          <div className="followup-list">
            {shown.map((r) => {
              const vMeta = FOLLOWUP_VISIT_TYPES.find((v) => v.id === r.visitType);
              const overdue = r.status === 'open' && r.dueDate < today;
              const isToday = r.status === 'open' && r.dueDate === today;
              const msg = buildFollowUpMessage({ name: r.name, visitType: r.visitType, clinicName, lang });
              const waUrl = buildWhatsAppUrl(r.phone, msg);
              return (
                <div key={r.id} className={`followup-row ${r.status === 'done' ? 'done' : overdue ? 'overdue' : ''}`}>
                  <button
                    type="button"
                    className={`check-box ${r.status === 'done' ? 'checked' : ''}`}
                    onClick={() => toggleDone(r.id)}
                    title="Mark done"
                  >
                    {r.status === 'done' && <IconCheck size={12} />}
                  </button>
                  <div className="followup-main">
                    <div className="badge-row">
                      <strong>{r.name}</strong>
                      <span className="badge badge-neutral">{vMeta?.label || r.visitType}</span>
                      {overdue && <span className="badge diff-hard">Overdue</span>}
                      {isToday && <span className="badge diff-medium">Due Today</span>}
                    </div>
                    <span className="muted small tabular">{r.phone} · Due {r.dueDate}</span>
                  </div>
                  <div className="btn-group">
                    {waUrl && (
                      <a className="btn-primary btn-sm" href={waUrl} target="_blank" rel="noopener noreferrer">
                        <IconMessageCircle size={14} /> Send
                      </a>
                    )}
                    <button type="button" className="icon-trash" onClick={() => deleteEntry(r.id)} title="Delete">
                      <IconTrash size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
