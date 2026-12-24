import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../supabaseClient';
import { formatINR, isMissingTableError, todayIsoDate } from '../config';
import { DEFAULT_CHECKLIST_ITEMS } from '../data/contentData';
import {
  IconCalculator,
  IconCheck,
  IconClipboardCheck,
  IconPlus,
  IconRefresh,
  IconTrash,
} from './Icons';

const CALC_STORAGE_KEY = 'dgg_calc_inputs_v2';
const CHECK_STORAGE_KEY = 'dgg_checklist_local_v2';
const CUSTOM_TASKS_KEY = 'dgg_checklist_custom_v2';
const DEVICE_KEY_STORAGE = 'dgg_device_owner_key_v2';

const DEFAULT_CALC = {
  rent: 35000,
  salaries: 45000,
  utilities: 12000,
  emis: 20000,
  misc: 8000,
  chairs: 2,
  daysPerMonth: 25,
  productiveHoursPerChair: 4,
  targetSurplus: 80000,
};

const PROCEDURES = [
  { id: 'scaling', name: 'Ultrasonic Scaling & Polishing', mins: 30, consumables: 180, lab: 0 },
  { id: 'composite', name: 'Posterior Composite Restoration', mins: 40, consumables: 420, lab: 0 },
  { id: 'extraction', name: 'Routine Extraction', mins: 30, consumables: 280, lab: 0 },
  { id: 'rct', name: 'Single-Sitting / Rotary RCT (Molar)', mins: 75, consumables: 1350, lab: 0 },
  { id: 'zirconia', name: 'Monolithic Zirconia Crown', mins: 60, consumables: 550, lab: 2200 },
  { id: 'implant', name: 'Single Implant Surgical Stage (Excl. Prostho)', mins: 75, consumables: 8500, lab: 0 },
];

function getDeviceKey() {
  try {
    let k = localStorage.getItem(DEVICE_KEY_STORAGE);
    if (!k) {
      k = `dev_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(DEVICE_KEY_STORAGE, k);
    }
    return k;
  } catch {
    return 'dev_local';
  }
}

export default function ToolsView({ user, initialSubTab = 'calc', v2Ready, notify }) {
  const [subTab, setSubTab] = useState(initialSubTab || 'calc');

  useEffect(() => {
    if (initialSubTab) setSubTab(initialSubTab);
  }, [initialSubTab]);

  // --- COST CALCULATOR STATE ---
  const [calc, setCalc] = useState(() => {
    try {
      const saved = localStorage.getItem(CALC_STORAGE_KEY);
      return saved ? { ...DEFAULT_CALC, ...JSON.parse(saved) } : DEFAULT_CALC;
    } catch {
      return DEFAULT_CALC;
    }
  });
  const [labOverrides, setLabOverrides] = useState({});

  useEffect(() => {
    try {
      localStorage.setItem(CALC_STORAGE_KEY, JSON.stringify(calc));
    } catch {}
  }, [calc]);

  const calcStats = useMemo(() => {
    const fixed =
      Number(calc.rent || 0) +
      Number(calc.salaries || 0) +
      Number(calc.utilities || 0) +
      Number(calc.emis || 0) +
      Number(calc.misc || 0);
    const totalHours = Math.max(
      1,
      Number(calc.chairs || 1) * Number(calc.daysPerMonth || 1) * Number(calc.productiveHoursPerChair || 1)
    );
    const breakEvenHr = fixed / totalHours;
    const targetHr = (fixed + Number(calc.targetSurplus || 0)) / totalHours;
    return { fixed, totalHours, breakEvenHr, targetHr };
  }, [calc]);

  // --- CHECKLIST STATE ---
  const [checkDate, setCheckDate] = useState(todayIsoDate());
  const [doneMap, setDoneMap] = useState({});
  const [customItems, setCustomItems] = useState(() => {
    try {
      const saved = localStorage.getItem(CUSTOM_TASKS_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [newTaskText, setNewTaskText] = useState('');
  const [newTaskCat, setNewTaskCat] = useState('Morning Opening');
  const [syncMode, setSyncMode] = useState('local'); // 'local' | 'supabase'
  const [savingItem, setSavingItem] = useState('');

  const ownerKey = user?.id ? `user_${user.id}` : getDeviceKey();
  const allItems = useMemo(() => [...DEFAULT_CHECKLIST_ITEMS, ...customItems], [customItems]);

  const groupedItems = useMemo(() => {
    const g = {};
    allItems.forEach((it) => {
      if (!g[it.category]) g[it.category] = [];
      g[it.category].push(it);
    });
    return g;
  }, [allItems]);

  useEffect(() => {
    loadChecklist(checkDate);
  }, [checkDate, ownerKey, v2Ready]);

  async function loadChecklist(dateStr) {
    // Load local cache first for snappy UI
    let localData = {};
    try {
      const raw = JSON.parse(localStorage.getItem(CHECK_STORAGE_KEY) || '{}');
      localData = raw[`${ownerKey}_${dateStr}`] || {};
    } catch {}
    setDoneMap(localData);

    if (!supabase || !v2Ready) {
      setSyncMode('local');
      return;
    }

    const { data, error } = await supabase
      .from('clinic_checklists')
      .select('item_key, is_done')
      .eq('owner_key', ownerKey)
      .eq('check_date', dateStr);

    if (error) {
      if (!isMissingTableError(error)) {
        setSyncMode('local');
      } else {
        setSyncMode('local');
      }
      return;
    }

    const merged = { ...localData };
    (data || []).forEach((row) => {
      merged[row.item_key] = Boolean(row.is_done);
    });
    setDoneMap(merged);
    setSyncMode('supabase');
  }

  function saveLocalMap(nextMap) {
    try {
      const raw = JSON.parse(localStorage.getItem(CHECK_STORAGE_KEY) || '{}');
      raw[`${ownerKey}_${checkDate}`] = nextMap;
      localStorage.setItem(CHECK_STORAGE_KEY, JSON.stringify(raw));
    } catch {}
  }

  async function toggleCheck(item) {
    const nextVal = !doneMap[item.key];
    const nextMap = { ...doneMap, [item.key]: nextVal };
    setDoneMap(nextMap);
    saveLocalMap(nextMap);

    if (supabase && syncMode === 'supabase') {
      setSavingItem(item.key);
      const { error } = await supabase.from('clinic_checklists').upsert(
        [
          {
            owner_key: ownerKey,
            profile_id: user?.id || null,
            check_date: checkDate,
            item_key: item.key,
            label: item.label,
            category: item.category,
            is_done: nextVal,
            updated_at: new Date().toISOString(),
          },
        ],
        { onConflict: 'owner_key,check_date,item_key' }
      );
      setSavingItem('');
      if (error && !isMissingTableError(error)) {
        notify(`Saved locally (sync notice: ${error.message})`, 'error');
      }
    }
  }

  function addCustomTask(e) {
    e.preventDefault();
    const label = newTaskText.trim();
    if (!label) return;
    const item = { key: `custom_${Date.now()}`, category: newTaskCat, label, custom: true };
    const next = [...customItems, item];
    setCustomItems(next);
    try {
      localStorage.setItem(CUSTOM_TASKS_KEY, JSON.stringify(next));
    } catch {}
    setNewTaskText('');
    notify('Custom task added.');
  }

  function deleteCustomTask(key) {
    const next = customItems.filter((i) => i.key !== key);
    setCustomItems(next);
    try {
      localStorage.setItem(CUSTOM_TASKS_KEY, JSON.stringify(next));
    } catch {}
  }

  function resetToday() {
    setDoneMap({});
    saveLocalMap({});
    notify(`Cleared checks for ${checkDate} locally.`);
  }

  const completedCount = allItems.filter((i) => doneMap[i.key]).length;
  const pctDone = allItems.length > 0 ? Math.round((completedCount / allItems.length) * 100) : 0;

  return (
    <div className="section-stack">
      <div className="view-hero-bar">
        <div>
          <h2 className="view-title">Clinic Operations Suite</h2>
          <p className="muted">Everyday business tools right inside your browser — zero mobile app download required.</p>
        </div>
      </div>

      <div className="subtabs">
        <button className={subTab === 'calc' ? 'active' : ''} onClick={() => setSubTab('calc')}>
          <IconCalculator size={15} /> Cost &amp; Fee Calculator
        </button>
        <button className={subTab === 'checklist' ? 'active' : ''} onClick={() => setSubTab('checklist')}>
          <IconClipboardCheck size={15} /> Daily Ops Checklist ({pctDone}%)
        </button>
      </div>

      {subTab === 'calc' && (
        <div className="calc-layout">
          <div className="panel-card form-stack">
            <div className="panel-head-inline">
              <h3>Monthly Fixed Overheads</h3>
              <button className="btn-link" onClick={() => setCalc(DEFAULT_CALC)}>
                <IconRefresh size={13} /> Reset defaults
              </button>
            </div>

            <div className="form-grid-2">
              <label className="input-group">
                <span>Clinic Rent (₹/mo)</span>
                <input type="number" min="0" value={calc.rent} onChange={(e) => setCalc({ ...calc, rent: e.target.value })} />
              </label>
              <label className="input-group">
                <span>Staff &amp; Associate Pay (₹/mo)</span>
                <input type="number" min="0" value={calc.salaries} onChange={(e) => setCalc({ ...calc, salaries: e.target.value })} />
              </label>
              <label className="input-group">
                <span>Power, Water, BMW &amp; Software</span>
                <input type="number" min="0" value={calc.utilities} onChange={(e) => setCalc({ ...calc, utilities: e.target.value })} />
              </label>
              <label className="input-group">
                <span>Equipment EMIs &amp; AMCs</span>
                <input type="number" min="0" value={calc.emis} onChange={(e) => setCalc({ ...calc, emis: e.target.value })} />
              </label>
              <label className="input-group">
                <span>Marketing &amp; Misc (₹/mo)</span>
                <input type="number" min="0" value={calc.misc} onChange={(e) => setCalc({ ...calc, misc: e.target.value })} />
              </label>
              <label className="input-group">
                <span>Target Monthly Surplus (₹/mo)</span>
                <input type="number" min="0" value={calc.targetSurplus} onChange={(e) => setCalc({ ...calc, targetSurplus: e.target.value })} />
              </label>
            </div>

            <h3 style={{ marginTop: 8 }}>Realistic Chair Capacity</h3>
            <div className="form-grid-3">
              <label className="input-group">
                <span>Active Chairs</span>
                <input type="number" min="1" max="20" value={calc.chairs} onChange={(e) => setCalc({ ...calc, chairs: e.target.value })} />
              </label>
              <label className="input-group">
                <span>Working Days / Mo</span>
                <input type="number" min="1" max="31" value={calc.daysPerMonth} onChange={(e) => setCalc({ ...calc, daysPerMonth: e.target.value })} />
              </label>
              <label className="input-group">
                <span>Booked Hrs / Chair / Day</span>
                <input type="number" min="1" max="12" step="0.5" value={calc.productiveHoursPerChair} onChange={(e) => setCalc({ ...calc, productiveHoursPerChair: e.target.value })} />
              </label>
            </div>
            <p className="muted small">
              Tip: Clinics often stay open 8–9 hrs/day but book ~4–5 productive chair-hours per chair. Using realistic booked hours keeps fees sustainable.
            </p>
          </div>

          <div className="calc-results-col">
            <div className="kpi-row">
              <div className="kpi-card kpi-dark">
                <span>Break-Even Chair Rate</span>
                <strong>{formatINR(Math.round(calcStats.breakEvenHr))}/hr</strong>
                <small>Overhead: {formatINR(calcStats.fixed)} / {calcStats.totalHours} hrs</small>
              </div>
              <div className="kpi-card kpi-emerald">
                <span>Target Rate (with Surplus)</span>
                <strong>{formatINR(Math.round(calcStats.targetHr))}/hr</strong>
                <small>Incl. {formatINR(calc.targetSurplus)}/mo surplus</small>
              </div>
            </div>

            <div className="panel-card">
              <h3>Suggested Procedure Fee Benchmarks</h3>
              <p className="muted small" style={{ marginBottom: 12 }}>
                Estimated minimum vs. target fee using chair-time × hourly rate + consumables + lab fee (editable lab fee for Zirconia/custom cases).
              </p>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Procedure</th>
                      <th>Time</th>
                      <th>Consum. + Lab</th>
                      <th>Break-Even</th>
                      <th>Target Fee</th>
                    </tr>
                  </thead>
                  <tbody>
                    {PROCEDURES.map((p) => {
                      const labVal = labOverrides[p.id] !== undefined ? Number(labOverrides[p.id]) : p.lab;
                      const chairHr = p.mins / 60;
                      const direct = p.consumables + labVal;
                      const minFee = Math.ceil((chairHr * calcStats.breakEvenHr + direct) / 50) * 50;
                      const targetFee = Math.ceil((chairHr * calcStats.targetHr + direct) / 50) * 50;
                      return (
                        <tr key={p.id}>
                          <td><strong>{p.name}</strong></td>
                          <td>{p.mins}m</td>
                          <td>
                            {p.id === 'zirconia' ? (
                              <div className="inline-lab-input">
                                <span className="muted small">{formatINR(p.consumables)} +</span>
                                <input
                                  type="number"
                                  min="0"
                                  value={labVal}
                                  onChange={(e) => setLabOverrides({ ...labOverrides, [p.id]: e.target.value })}
                                  aria-label="Lab fee"
                                />
                              </div>
                            ) : (
                              formatINR(direct)
                            )}
                          </td>
                          <td>{formatINR(minFee)}</td>
                          <td className="fee-strong">{formatINR(targetFee)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="muted small" style={{ marginTop: 10 }}>
                Illustrative planning estimate only — excludes specialist consultant splits, taxes, and complex retreatments.
              </p>
            </div>
          </div>
        </div>
      )}

      {subTab === 'checklist' && (
        <div className="section-stack">
          <div className="panel-card checklist-top">
            <div className="checklist-head-row">
              <div>
                <h3>Clinic Safety &amp; Maintenance Log</h3>
                <p className="muted small">
                  {syncMode === 'supabase'
                    ? 'Synced live to Supabase for this account/device.'
                    : 'Saved in your browser (run supabase_migration_v2.sql to sync across devices).'}
                </p>
              </div>
              <div className="btn-group">
                <input
                  type="date"
                  className="date-input"
                  value={checkDate}
                  onChange={(e) => setCheckDate(e.target.value)}
                />
                <button className="btn-ghost btn-sm" onClick={resetToday}>Reset</button>
              </div>
            </div>

            <div className="progress-block">
              <div className="seat-labels">
                <span>{completedCount} of {allItems.length} tasks completed</span>
                <span>{pctDone}%</span>
              </div>
              <div className="seat-track tall">
                <div className="seat-fill" style={{ width: `${pctDone}%` }} />
              </div>
            </div>
          </div>

          <div className="checklist-grid">
            {Object.entries(groupedItems).map(([cat, items]) => (
              <div key={cat} className="panel-card">
                <h3 className="cat-heading">{cat}</h3>
                <div className="check-list">
                  {items.map((item) => {
                    const checked = Boolean(doneMap[item.key]);
                    return (
                      <div key={item.key} className={`check-item ${checked ? 'done' : ''}`}>
                        <button
                          type="button"
                          className="check-btn"
                          onClick={() => toggleCheck(item)}
                          disabled={savingItem === item.key}
                        >
                          <span className={`check-box ${checked ? 'checked' : ''}`}>
                            {checked && <IconCheck size={13} />}
                          </span>
                          <span className="check-label">{item.label}</span>
                        </button>
                        {item.custom && (
                          <button
                            type="button"
                            className="icon-trash"
                            onClick={() => deleteCustomTask(item.key)}
                            title="Delete custom task"
                          >
                            <IconTrash size={14} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={addCustomTask} className="panel-card add-task-row">
            <select value={newTaskCat} onChange={(e) => setNewTaskCat(e.target.value)}>
              <option>Morning Opening</option>
              <option>Sterilization &amp; Autoclave</option>
              <option>Chairside Turnover</option>
              <option>End-of-Day Closing</option>
              <option>Weekly / Compliance</option>
            </select>
            <input
              placeholder="Add custom clinic task (e.g. Check oxygen cylinder pressure)..."
              value={newTaskText}
              onChange={(e) => setNewTaskText(e.target.value)}
            />
            <button type="submit" className="btn-primary btn-sm">
              <IconPlus size={15} /> Add Task
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
