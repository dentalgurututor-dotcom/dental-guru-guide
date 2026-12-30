import { useEffect, useMemo, useRef, useState } from 'react';
import { checkRateLimit, createIdempotencyKey, isMissingColumnError } from '../utils/appUtils';
import { supabase } from '../supabaseClient';
import {
  APP_NAME,
  LAB_SPONSOR_CONFIG,
  ORGANIZER_WHATSAPP,
  SURVIVAL_PACK_CONFIG,
  buildWhatsAppUrl,
  formatINR,
  hasValidOrganizerWhatsApp,
  isMissingTableError,
  normalizePhone,
  todayIsoDate,
} from '../config';
import { DEFAULT_CHECKLIST_ITEMS } from '../data/contentData';
import {
  CONSENT_TEMPLATES,
  POST_OP_SHEETS,
  REORDER_STOCK_TEMPLATE,
} from '../data/survivalPackData';
import {
  IconBell,
  IconCalculator,
  IconCheck,
  IconCheckCircle,
  IconClipboardCheck,
  IconFileText,
  IconLock,
  IconMessageCircle,
  IconPlus,
  IconPrinter,
  IconRefresh,
  IconSyringe,
  IconTag,
  IconTrash,
  IconTooth,
  IconX,
} from './Icons';
import { FdiToothChart, HowItWorksStrip, ProgressRing, SectionBanner } from './UiPrimitives';
import { FollowUpQueue, LaDoseCalculator } from './ChairsideWidgets';
import AreaAutocomplete from './AreaAutocomplete';
import { resolveCanonicalArea } from '../utils/locations';

const CALC_STORAGE_PREFIX = 'dgg_calc_inputs_v3_';
const CHECK_STORAGE_KEY = 'dgg_checklist_local_v2';
const CUSTOM_TASKS_PREFIX = 'dgg_checklist_custom_v3_';
const DEVICE_KEY_STORAGE = 'dgg_device_owner_key_v2';
const PACK_ORDER_PREFIX = 'dgg_survival_pack_order_v3_';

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
      const randBytes = new Uint8Array(8);
    if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
      globalThis.crypto.getRandomValues(randBytes);
      k = `dev_${Array.from(randBytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
    } else if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.randomUUID) {
      k = `dev_${globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    } else {
      throw new Error('Secure random generator unavailable');
    }
      localStorage.setItem(DEVICE_KEY_STORAGE, k);
    }
    return k;
  } catch {
    return 'dev_local';
  }
}

export default function ToolsView({ user, initialSubTab = 'calc', v2Ready, monetizationReady, onOpenChairRental, notify }) {
  const userScope = user?.id || 'guest';
  const calcKey = `${CALC_STORAGE_PREFIX}${userScope}`;
  const customTasksKey = `${CUSTOM_TASKS_PREFIX}${userScope}`;
  const packOrderKey = `${PACK_ORDER_PREFIX}${userScope}`;
  const lastCalcKeyRef = useRef(calcKey);
  const [subTab, setSubTab] = useState(initialSubTab || 'calc');

  useEffect(() => {
    if (initialSubTab) setSubTab(initialSubTab);
  }, [initialSubTab]);

  // --- COST CALCULATOR STATE ---
  const [calc, setCalc] = useState(() => {
    try {
      const saved = localStorage.getItem(calcKey);
      return saved ? { ...DEFAULT_CALC, ...JSON.parse(saved) } : DEFAULT_CALC;
    } catch {
      return DEFAULT_CALC;
    }
  });
  const [labOverrides, setLabOverrides] = useState({});

  useEffect(() => {
    if (lastCalcKeyRef.current !== calcKey) {
      return;
    }
    try {
      localStorage.setItem(calcKey, JSON.stringify(calc));
    } catch {}
  }, [calc, calcKey]);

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

  // --- LAB QUOTE SPONSOR MODAL ---
  const [showLabModal, setShowLabModal] = useState(false);
  const [labName, setLabName] = useState(user?.full_name || '');
  const [labClinic, setLabClinic] = useState('');
  const [labPhone, setLabPhone] = useState(user?.phone || '');
  const [labArea, setLabArea] = useState(user?.area || '');
  const [labVolume, setLabVolume] = useState(LAB_SPONSOR_CONFIG.monthlyVolumes[1]);
  const [labWorks, setLabWorks] = useState(['Monolithic Zirconia', 'E-max / Veneers']);
  const [submittingLab, setSubmittingLab] = useState(false);

  function toggleLabWork(w) {
    setLabWorks((prev) => (prev.includes(w) ? prev.filter((x) => x !== w) : [...prev, w]));
  }

  async function submitLabQuote(e) {
    e.preventDefault();
    if (!monetizationReady || !supabase) {
      notify('Run supabase_migration_v3_monetization.sql in Supabase SQL Editor first to log quote requests.', 'error');
      return;
    }
    const rl = checkRateLimit('lab_quote', 4, 60000);
    if (!rl.allowed) {
      notify(`Please wait ${rl.retryAfterSec}s before sending another quote request.`, 'error');
      return;
    }
    setSubmittingLab(true);
    const cleanPhone = normalizePhone(labPhone);
    const labRow = {
      request_type: 'lab_quote',
      profile_id: user?.id || null,
      name: labName.trim(),
      clinic_name: labClinic.trim() || null,
      phone: cleanPhone,
      area: resolveCanonicalArea(labArea).area || null,
      plan_code: 'lab_zirconia',
      amount: 0,
      idempotency_key: createIdempotencyKey(),
      details: {
        current_zirconia_lab_fee: Number(labOverrides.zirconia ?? 2200),
        monthly_volume: labVolume,
        work_types: labWorks,
      },
      status: 'pending',
    };
    let { error } = await supabase.from('monetization_requests').insert([labRow]);
    if (error && isMissingColumnError(error, 'idempotency_key')) {
      const { idempotency_key, ...legacyLab } = labRow;
      ({ error } = await supabase.from('monetization_requests').insert([legacyLab]));
    }
    setSubmittingLab(false);
    if (error) {
      notify(`Quote error: ${error.message}`, 'error');
      return;
    }

    const msg = `Hi! Lab rate quote request via ${APP_NAME}. Name: ${labName.trim()}, Clinic: ${labClinic.trim() || 'TBA'}, Area: ${labArea.trim() || 'Bengaluru'}, Volume: ${labVolume}, Work: ${labWorks.join(', ')}, Current Zirconia Lab Fee: ${formatINR(labOverrides.zirconia ?? 2200)}, Phone: ${cleanPhone}`;
    setShowLabModal(false);
    notify('Lab rate request submitted! We will match a partner lab shortly.');
    if (hasValidOrganizerWhatsApp()) {
      const url = buildWhatsAppUrl(ORGANIZER_WHATSAPP, msg);
      if (url) window.open(url, '_blank', 'noopener,noreferrer');
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(msg).catch(() => {});
    }
  }

  // --- CHECKLIST STATE ---
  const [checkDate, setCheckDate] = useState(todayIsoDate());
  const [doneMap, setDoneMap] = useState({});
  const [customItems, setCustomItems] = useState(() => {
    try {
      const saved = localStorage.getItem(customTasksKey);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [newTaskText, setNewTaskText] = useState('');
  const [newTaskCat, setNewTaskCat] = useState('Morning Opening');
  const [syncMode, setSyncMode] = useState('local');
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
      setSyncMode('local');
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
    const prevMap = doneMap;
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
        setDoneMap(prevMap);
        saveLocalMap(prevMap);
        notify(`Could not sync change — reverted (${error.message})`, 'error');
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
      localStorage.setItem(customTasksKey, JSON.stringify(next));
    } catch {}
    setNewTaskText('');
    notify('Custom task added.');
  }

  function deleteCustomTask(key) {
    const next = customItems.filter((i) => i.key !== key);
    setCustomItems(next);
    try {
      localStorage.setItem(customTasksKey, JSON.stringify(next));
    } catch {}
  }

  function resetToday() {
    setDoneMap({});
    saveLocalMap({});
    notify(`Cleared checks for ${checkDate} locally.`);
  }

  useEffect(() => {
    lastCalcKeyRef.current = calcKey;
    try {
      const saved = localStorage.getItem(calcKey);
      setCalc(saved ? { ...DEFAULT_CALC, ...JSON.parse(saved) } : DEFAULT_CALC);
    } catch {
      setCalc(DEFAULT_CALC);
    }
    try {
      const savedTasks = localStorage.getItem(customTasksKey);
      setCustomItems(savedTasks ? JSON.parse(savedTasks) : []);
    } catch {
      setCustomItems([]);
    }
    try {
      const savedOrd = localStorage.getItem(packOrderKey);
      setPackOrder(savedOrd ? JSON.parse(savedOrd) : null);
    } catch {
      setPackOrder(null);
    }
  }, [calcKey, customTasksKey, packOrderKey]);

  const completedCount = allItems.filter((i) => doneMap[i.key]).length;
  const pctDone = allItems.length > 0 ? Math.round((completedCount / allItems.length) * 100) : 0;

  // --- SURVIVAL PACK (₹299 UPI-APPROVAL UNLOCKED) ---
  const [packOrder, setPackOrder] = useState(() => {
    try {
      const saved = localStorage.getItem(packOrderKey);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [packName, setPackName] = useState(user?.full_name || '');
  const [packClinic, setPackClinic] = useState('');
  const [packPhone, setPackPhone] = useState(user?.phone || '');
  const [lookupPhone, setLookupPhone] = useState(user?.phone || '');
  const [submittingPack, setSubmittingPack] = useState(false);
  const [checkingPack, setCheckingPack] = useState(false);
  const [showPackModal, setShowPackModal] = useState(false);
  const [activeTemplate, setActiveTemplate] = useState('postop'); // 'postop' | 'consent' | 'labrx' | 'stock'
  const [printClinicHeader, setPrintClinicHeader] = useState('');
  const [printClinicPhone, setPrintClinicPhone] = useState('');
  const [checkFilter, setCheckFilter] = useState('all');
  const [labRxTeeth, setLabRxTeeth] = useState([]);

  const packUnlocked =
    packOrder && ['approved', 'paid', 'completed'].includes(String(packOrder.status || '').toLowerCase());

  useEffect(() => {
    if (subTab === 'pack' && monetizationReady && (packOrder?.id || user?.phone)) {
      refreshPackStatus(packOrder?.id, user?.phone || packOrder?.phone, true);
    }
  }, [subTab, monetizationReady]);

  function savePackOrder(row) {
    setPackOrder(row);
    try {
      if (row) localStorage.setItem(packOrderKey, JSON.stringify(row));
      else localStorage.removeItem(packOrderKey);
    } catch {}
  }

  async function refreshPackStatus(orderId, phoneNum, silent = false) {
    if (!supabase || !monetizationReady) return;
    setCheckingPack(true);
    let query = supabase
      .from('monetization_requests')
      .select('id, name, clinic_name, phone, status, amount, created_at')
      .eq('request_type', 'survival_pack')
      .neq('status', 'cancelled')
      .order('created_at', { ascending: false })
      .limit(1);

    if (orderId) {
      query = query.eq('id', orderId);
    } else if (phoneNum) {
      query = query.eq('phone', normalizePhone(phoneNum));
    } else {
      setCheckingPack(false);
      return;
    }

    const { data, error } = await query.maybeSingle();
    setCheckingPack(false);
    if (error) {
      if (!silent) notify(`Status check error: ${error.message}`, 'error');
      return;
    }
    if (data) {
      savePackOrder(data);
      if (data.clinic_name && !printClinicHeader) setPrintClinicHeader(data.clinic_name);
      if (!silent) {
        notify(
          ['approved', 'paid', 'completed'].includes(data.status)
            ? 'Pack unlocked! You can now print or save all 4 templates.'
            : `Order status: ${data.status}. Complete UPI confirmation on WhatsApp to unlock.`
        );
      }
    } else if (!silent) {
      notify('No active Survival Pack order found for that number.', 'error');
    }
  }

  async function submitPackRequest(e) {
    e.preventDefault();
    if (!monetizationReady || !supabase) {
      notify('Run supabase_migration_v3_monetization.sql in Supabase SQL Editor first.', 'error');
      return;
    }
    const rl = checkRateLimit('survival_pack', 3, 60000);
    if (!rl.allowed) {
      notify(`Please wait ${rl.retryAfterSec}s before retrying.`, 'error');
      return;
    }
    setSubmittingPack(true);
    const cleanPhone = normalizePhone(packPhone);
    const packRow = {
      request_type: 'survival_pack',
      profile_id: user?.id || null,
      name: packName.trim(),
      clinic_name: packClinic.trim() || null,
      phone: cleanPhone,
      area: user?.area || null,
      plan_code: SURVIVAL_PACK_CONFIG.planCode,
      amount: SURVIVAL_PACK_CONFIG.price,
      idempotency_key: createIdempotencyKey(),
      details: { pack: 'clinic_survival_pack_v1' },
      status: 'pending',
    };
    let { data, error } = await supabase
      .from('monetization_requests')
      .insert([packRow])
      .select('id, name, clinic_name, phone, status, amount, created_at')
      .single();
    if (error && isMissingColumnError(error, 'idempotency_key')) {
      const { idempotency_key, ...legacyPack } = packRow;
      ({ data, error } = await supabase
        .from('monetization_requests')
        .insert([legacyPack])
        .select('id, name, clinic_name, phone, status, amount, created_at')
        .single());
    }
    setSubmittingPack(false);

    if (error) {
      notify(`Order error: ${error.message}`, 'error');
      return;
    }

    savePackOrder(data);
    setLookupPhone(cleanPhone);
    if (packClinic.trim()) setPrintClinicHeader(packClinic.trim());
    setShowPackModal(false);

    const msg = `Hi! I requested the ${SURVIVAL_PACK_CONFIG.title} (${formatINR(SURVIVAL_PACK_CONFIG.price)}) via ${APP_NAME}. Name: ${packName.trim()}, Clinic: ${packClinic.trim() || 'TBA'}, Phone: ${cleanPhone}. Please share the UPI QR so I can unlock it.`;
    notify('Order saved! Complete payment via WhatsApp — unlocks once Admin approves.');
    if (hasValidOrganizerWhatsApp()) {
      const url = buildWhatsAppUrl(ORGANIZER_WHATSAPP, msg);
      if (url) window.open(url, '_blank', 'noopener,noreferrer');
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(msg).catch(() => {});
    }
  }

  async function cancelPackOrder() {
    if (!packOrder?.id || !supabase) return;
    if (!window.confirm('Cancel this pending Survival Pack request?')) return;
    const { error } = await supabase
      .from('monetization_requests')
      .update({ status: 'cancelled' })
      .eq('id', packOrder.id);
    if (error) {
      notify(`Cancel error: ${error.message}`, 'error');
      return;
    }
    savePackOrder(null);
    notify('Pending order cancelled.');
  }

  const overheadSlices = [
    { label: 'Rent', value: Number(calc.rent || 0), color: '#0b4f3c' },
    { label: 'Salaries', value: Number(calc.salaries || 0), color: '#0d9488' },
    { label: 'Utilities', value: Number(calc.utilities || 0), color: '#2563eb' },
    { label: 'EMIs', value: Number(calc.emis || 0), color: '#d97706' },
    { label: 'Misc', value: Number(calc.misc || 0), color: '#64748b' },
    { label: 'Surplus', value: Number(calc.targetSurplus || 0), color: '#10b981' },
  ];
  const overheadGrand = Math.max(1, overheadSlices.reduce((s, x) => s + x.value, 0));

  function toggleRxTooth(t) {
    setLabRxTeeth((prev) => (prev.includes(t.fdi) ? prev.filter((x) => x !== t.fdi) : [...prev, t.fdi].sort()));
  }

  return (
    <div className="section-stack tone-scope-amber">
      <div className="no-print">
        <SectionBanner
          accent="amber"
          bannerKey="tools"
          illustrationAlt="Clinic operating cost breakdown, LA max dose syringe and BMW safety bins"
          kicker="Operatory Economics & Safety"
          title="Clinic Operations Suite"
          subtitle="Everyday calculators for YOUR clinic — monthly operating cost (not chair rent), LA dose safety, autoclave logs & follow-ups."
        />
      </div>

      <div className="subtabs subtabs-scroll no-print">
        <button className={subTab === 'calc' ? 'active' : ''} onClick={() => setSubTab('calc')}>
          <IconCalculator size={15} /> Cost &amp; Fee Calc
        </button>
        <button className={subTab === 'la_dose' ? 'active' : ''} onClick={() => setSubTab('la_dose')}>
          <IconSyringe size={15} /> LA Dose Calc
        </button>
        <button className={subTab === 'checklist' ? 'active' : ''} onClick={() => setSubTab('checklist')}>
          <IconClipboardCheck size={15} /> Ops Checklist ({pctDone}%)
        </button>
        <button className={subTab === 'followup' ? 'active' : ''} onClick={() => setSubTab('followup')}>
          <IconBell size={15} /> Follow-Up Queue
        </button>
        <button className={subTab === 'pack' ? 'active' : ''} onClick={() => setSubTab('pack')}>
          <IconFileText size={15} /> Survival Pack ({formatINR(SURVIVAL_PACK_CONFIG.price)})
        </button>
      </div>

      {/* NEW: LA & WEIGHT-BASED DOSE CALCULATOR */}
      {subTab === 'la_dose' && <LaDoseCalculator />}

      {/* NEW: LOCAL-ONLY FOLLOW-UP & RECALL QUEUE */}
      {subTab === 'followup' && <FollowUpQueue user={user} notify={notify} />}

      {/* SUBTAB 1: COST CALCULATOR + SPONSORED LAB QUOTE SLOT */}
      {subTab === 'calc' && (
        <div className="section-stack">
          <div className="not-rent-callout">
            <div>
              <strong>What this calculator does (Not Chair Rental Price):</strong>
              <p className="muted small" style={{ margin: '2px 0 0' }}>
                Enter <strong>your own clinic’s</strong> monthly rent, salaries &amp; EMIs to see what it costs you to run 1 chair for an hour — and what minimum fee to charge patients.
              </p>
            </div>
            {onOpenChairRental && (
              <button type="button" className="btn-ghost btn-sm" onClick={onOpenChairRental}>
                Looking to rent a chair? →
              </button>
            )}
          </div>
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
                <input type="number" min="0" value={calc.rent} onChange={(e) => setCalc({ ...calc, rent: e.target.value })} /><input type="range" min="0" max="200000" step="2500" value={Number(calc.rent || 0)} onChange={(e) => setCalc({ ...calc, rent: e.target.value })} className="clean-slider" />
              </label>
              <label className="input-group">
                <span>Staff &amp; Associate Pay (₹/mo)</span>
                <input type="number" min="0" value={calc.salaries} onChange={(e) => setCalc({ ...calc, salaries: e.target.value })} /><input type="range" min="0" max="300000" step="5000" value={Number(calc.salaries || 0)} onChange={(e) => setCalc({ ...calc, salaries: e.target.value })} className="clean-slider" />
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
                <input type="number" min="0" value={calc.targetSurplus} onChange={(e) => setCalc({ ...calc, targetSurplus: e.target.value })} /><input type="range" min="0" max="300000" step="5000" value={Number(calc.targetSurplus || 0)} onChange={(e) => setCalc({ ...calc, targetSurplus: e.target.value })} className="clean-slider" />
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
              Tip: Clinics often stay open 8–9 hrs/day while booking ~4–5 productive chair-hours per chair. Using realistic booked hours keeps fees sustainable.
            </p>
          </div>

          <div className="calc-results-col">
            <div className="kpi-row">
              <div className="kpi-card kpi-dark">
                <span>Your Cost to Run 1 Chair</span>
                <strong>{formatINR(Math.round(calcStats.breakEvenHr))}/hr</strong>
                <small>Min patient billing/hr · NOT chair rent</small>
              </div>
              <div className="kpi-card kpi-emerald">
                <span>Target Patient Fee Rate</span>
                <strong>{formatINR(Math.round(calcStats.targetHr))}/hr</strong>
                <small>Incl. {formatINR(calc.targetSurplus)}/mo surplus</small>
              </div>
            </div>

            <div className="panel-card cost-breakdown-card">
              <div className="panel-head-inline" style={{ marginBottom: 8 }}>
                <h3>Monthly Cost Mix (Incl. Target Surplus)</h3>
                <strong className="tabular small">{formatINR(overheadGrand)}/mo</strong>
              </div>
              <div className="stacked-bar" role="img" aria-label="Monthly overhead breakdown">
                {overheadSlices.filter((s) => s.value > 0).map((s) => (
                  <div key={s.label} className="stacked-seg" style={{ width: `${(s.value / overheadGrand) * 100}%`, background: s.color }} title={`${s.label}: ${formatINR(s.value)} (${Math.round((s.value / overheadGrand) * 100)}%)`} />
                ))}
              </div>
              <div className="legend-row">
                {overheadSlices.map((s) => (
                  <span key={s.label} className="legend-item"><i style={{ background: s.color }} /> {s.label} <strong>{Math.round((s.value / overheadGrand) * 100)}%</strong></span>
                ))}
              </div>
            </div>

            <div className="panel-card">
              <h3>Suggested Procedure Fee Benchmarks</h3>
              <p className="muted small" style={{ marginBottom: 12 }}>
                Estimated minimum vs. target fee using chair-time × hourly rate + consumables + lab fee (editable lab fee for Zirconia).
              </p>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Procedure</th>
                      <th>Time</th>
                      <th>Consum. + Lab</th>
                      <th>Min Patient Fee</th>
                      <th>Target Patient Fee</th>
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
                          <td className="fee-strong">
                            <span className="tabular">{formatINR(targetFee)}</span>
                            <div className="mini-margin-bar" title="Direct cost vs overhead vs surplus">
                              <span style={{ width: `${Math.min(100, (direct / Math.max(1, targetFee)) * 100)}%`, background: '#d97706' }} />
                              <span style={{ width: `${Math.min(100, ((chairHr * calcStats.breakEvenHr) / Math.max(1, targetFee)) * 100)}%`, background: '#0b4f3c' }} />
                              <span style={{ flex: 1, background: '#10b981' }} />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Sponsored B2B Lab Quote Slot */}
              {LAB_SPONSOR_CONFIG.enabled && (
                <div className="sponsor-slot">
                  <div className="sponsor-slot-copy">
                    <span className="sponsor-label">
                      <IconTag size={12} /> {LAB_SPONSOR_CONFIG.partnerLabel}
                    </span>
                    <h4>{LAB_SPONSOR_CONFIG.headline}</h4>
                    <p>{LAB_SPONSOR_CONFIG.subcopy}</p>
                  </div>
                  <button
                    type="button"
                    className="btn-primary btn-sm"
                    onClick={() => setShowLabModal(true)}
                  >
                    Request Lab Rate Quote
                  </button>
                </div>
              )}

              <p className="muted small" style={{ marginTop: 10 }}>
                Illustrative planning estimate only — excludes specialist consultant splits, taxes, and complex retreatments.
              </p>
            </div>
          </div>
          </div>
        </div>
      )}

      {/* SUBTAB 2: DAILY OPS CHECKLIST */}
      {subTab === 'checklist' && (
        <div className="section-stack">
          <div className="panel-card checklist-top sticky-check-head">
            <div className="checklist-head-row">
              <div className="ring-title-group">
                <ProgressRing value={pctDone} size={58} stroke={6} color="#059669" />
                <div>
                  <h3>Clinic Safety &amp; Maintenance Log</h3>
                  <p className="muted small">{completedCount} of {allItems.length} done · {syncMode === 'supabase' ? 'Synced live' : 'Saved locally'}</p>
                </div>
              </div>
              <div className="btn-group">
                <div className="lang-pills">
                  <button className={checkFilter === 'all' ? 'active' : ''} onClick={() => setCheckFilter('all')}>All</button>
                  <button className={checkFilter === 'pending' ? 'active' : ''} onClick={() => setCheckFilter('pending')}>Pending</button>
                  <button className={checkFilter === 'done' ? 'active' : ''} onClick={() => setCheckFilter('done')}>Done</button>
                </div>
                <input type="date" className="date-input" value={checkDate} onChange={(e) => setCheckDate(e.target.value)} />
                <button className="btn-ghost btn-sm" onClick={resetToday}>Reset</button>
              </div>
            </div>
          </div>

          <div className="checklist-grid">
            {Object.entries(groupedItems).map(([cat, items]) => (
              <div key={cat} className="panel-card">
                <div className="cat-head-row">
                  <h3 className="cat-heading">{cat}</h3>
                  {cat.includes('Sterilization') && (
                    <span className="bmw-dots" title="Indian BMW colour-coded bins: Red, Yellow, Blue, White sharps">
                      <i style={{ background: '#dc2626' }} /><i style={{ background: '#eab308' }} /><i style={{ background: '#2563eb' }} /><i style={{ background: '#ffffff', border: '1px solid #94a3b8' }} />
                    </span>
                  )}
                </div>
                <div className="check-list">
                  {items.filter((it) => checkFilter === 'all' ? true : checkFilter === 'done' ? Boolean(doneMap[it.key]) : !doneMap[it.key]).map((item) => {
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

      {/* SUBTAB 3: DIGITAL CLINIC SURVIVAL PACK */}
      {subTab === 'pack' && (
        <div className="section-stack">
          {!monetizationReady && (
            <div className="banner banner-warn no-print">
              <strong>Migration pending:</strong> Run <code>supabase_migration_v3_monetization.sql</code> in Supabase SQL Editor to enable Survival Pack orders &amp; unlock approvals.
            </div>
          )}

          {!packUnlocked ? (
            <div className="pack-grid">
              <div className="panel-card form-stack">
                <div className="listing-top">
                  <span className="badge badge-teal">Digital Printable Kit</span>
                  <span className="price">{formatINR(SURVIVAL_PACK_CONFIG.price)} one-time</span>
                </div>
                <h3 style={{ margin: 0 }}>{SURVIVAL_PACK_CONFIG.title}</h3>
                <p className="muted">{SURVIVAL_PACK_CONFIG.subtitle}</p>
                <ul className="pack-feature-list">
                  {SURVIVAL_PACK_CONFIG.contents.map((item) => (
                    <li key={item}><IconCheckCircle size={16} /> <span>{item}</span></li>
                  ))}
                </ul>

                {packOrder && packOrder.status === 'pending' ? (
                  <div className="order-status-box">
                    <div className="panel-head-inline">
                      <div>
                        <strong>Order Pending Approval</strong>
                        <div className="muted small">{packOrder.name} · {packOrder.phone} · {formatINR(packOrder.amount)}</div>
                      </div>
                      <span className="status-pill status-pending">pending</span>
                    </div>
                    <p className="muted small">
                      Complete UPI confirmation via WhatsApp — once Admin marks your order approved/paid, all 4 printable templates unlock right here.
                    </p>
                    <div className="btn-group">
                      <button className="btn-primary btn-sm" disabled={checkingPack} onClick={() => refreshPackStatus(packOrder.id, packOrder.phone)}>
                        <IconRefresh size={14} /> {checkingPack ? 'Checking...' : 'Check Unlock Status'}
                      </button>
                      {hasValidOrganizerWhatsApp() && (
                        <a
                          className="btn-ghost btn-sm"
                          href={buildWhatsAppUrl(ORGANIZER_WHATSAPP, `Hi! Following up on my Survival Pack order (${formatINR(packOrder.amount)}) for ${packOrder.name}, phone ${packOrder.phone}.`)}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <IconMessageCircle size={14} /> WhatsApp
                        </a>
                      )}
                      <button className="btn-pending" onClick={cancelPackOrder}>Cancel</button>
                    </div>
                  </div>
                ) : (
                  <button className="btn-primary btn-block" onClick={() => setShowPackModal(true)}>
                    Request Pack · {formatINR(SURVIVAL_PACK_CONFIG.price)}
                  </button>
                )}

                <div className="lookup-bar">
                  <span className="muted small">Already ordered on another phone/browser?</span>
                  <div className="search-row">
                    <input
                      type="tel"
                      placeholder="Enter order WhatsApp number"
                      value={lookupPhone}
                      onChange={(e) => setLookupPhone(e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      disabled={checkingPack}
                      onClick={() => refreshPackStatus(null, lookupPhone)}
                    >
                      Check Status
                    </button>
                  </div>
                </div>
                <p className="muted small">
                  Practice-management templates are editable aids; confirm local legal wording with your State Dental Council or advisor before patient use.
                </p>
              </div>

              {/* Partial Locked Preview */}
              <div className="panel-card form-stack">
                <div className="panel-head-inline">
                  <h3>Inside the Pack (Preview)</h3>
                  <span className="badge badge-neutral"><IconLock size={11} /> Locked until approved</span>
                </div>
                <div className="pack-preview-mock">
                  <div className="mock-head">
                    <strong>Post-Extraction Care Instructions (EN + ಕನ್ನಡ)</strong>
                    <span className="muted small">Printable A4</span>
                  </div>
                  <p>1. Bite firmly on the gauze pack placed by the doctor for 45 minutes...</p>
                  <p>2. ಡಾಕ್ಟರ್ ಇಟ್ಟ ಹತ್ತಿ/ಗಾಜ್ ಅನ್ನು 45 ನಿಮಿಷ ಗಟ್ಟಿಯಾಗಿ ಕಚ್ಚಿ ಹಿಡಿಯಿರಿ...</p>
                  <div className="mock-blur">
                    <p>3. Do not rinse vigorously, use a straw, smoke, or take alcohol for 24 hours.</p>
                    <p>4. Soft cool diet instructions + ice pack schedule + emergency red flags.</p>
                    <p>+ Full Informed Consent forms, Lab Rx slip &amp; Stock Reorder sheet.</p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="section-stack">
              <div className="banner banner-info banner-flex no-print">
                <span>
                  <IconCheckCircle size={15} style={{ verticalAlign: -3, marginRight: 5 }} />
                  <strong>Survival Pack Unlocked</strong> ({packOrder.name}) — Edit your clinic header below, pick any template, and hit <strong>Print / Save PDF</strong>.
                </span>
                <button className="btn-primary btn-sm" onClick={() => window.print()}>
                  <IconPrinter size={15} /> Print / Save PDF
                </button>
              </div>

              <div className="panel-card form-grid-2 no-print">
                <label className="input-group">
                  <span>Your Clinic Name (appears on printed headers)</span>
                  <input
                    placeholder="e.g. HSR Smile Studio"
                    value={printClinicHeader}
                    onChange={(e) => setPrintClinicHeader(e.target.value)}
                  />
                </label>
                <label className="input-group">
                  <span>Clinic Phone / Timings</span>
                  <input
                    placeholder="e.g. +91 98XXX XXXXX · 10 AM – 8 PM"
                    value={printClinicPhone}
                    onChange={(e) => setPrintClinicPhone(e.target.value)}
                  />
                </label>
              </div>

              <div className="subtabs no-print">
                <button className={activeTemplate === 'postop' ? 'active' : ''} onClick={() => setActiveTemplate('postop')}>Post-Op Sheets (EN + ಕನ್ನಡ)</button>
                <button className={activeTemplate === 'consent' ? 'active' : ''} onClick={() => setActiveTemplate('consent')}>Consent Forms (4)</button>
                <button className={activeTemplate === 'labrx' ? 'active' : ''} onClick={() => setActiveTemplate('labrx')}>Dental Lab Rx Slip</button>
                <button className={activeTemplate === 'stock' ? 'active' : ''} onClick={() => setActiveTemplate('stock')}>Stock Reorder Sheet</button>
              </div>

              <div className="printable-area pack-print-sheet">
                <div className="doc-header">
                  <div>
                    <span className="doc-kicker">{printClinicHeader || 'Your Dental Clinic Name'}</span>
                    <h3>
                      {activeTemplate === 'postop' && 'Patient Post-Operative Care Instructions'}
                      {activeTemplate === 'consent' && 'Patient Informed Consent Templates'}
                      {activeTemplate === 'labrx' && 'Dental Laboratory Work Authorization (Rx)'}
                      {activeTemplate === 'stock' && 'Monthly Stock Reorder & Operating Cost Sheet'}
                    </h3>
                  </div>
                  <div className="doc-meta">{printClinicPhone || 'Phone: ________________'}<br />Date: ________________</div>
                </div>

                {activeTemplate === 'postop' && (
                  <div className="form-stack">
                    {POST_OP_SHEETS.map((sheet) => (
                      <div key={sheet.id} className="template-block">
                        <h4>{sheet.title} / {sheet.knTitle}</h4>
                        <div className="bilingual-grid">
                          <ol className="tpl-list">{sheet.en.map((line) => <li key={line}>{line}</li>)}</ol>
                          <ol className="tpl-list">{sheet.kn.map((line) => <li key={line}>{line}</li>)}</ol>
                        </div>
                        <p className="doc-note"><strong>When to contact the clinic:</strong> {sheet.redFlags}</p>
                      </div>
                    ))}
                  </div>
                )}

                {activeTemplate === 'consent' && (
                  <div className="form-stack">
                    {CONSENT_TEMPLATES.map((c) => (
                      <div key={c.id} className="template-block">
                        <h4>{c.title}</h4>
                        <ul className="tpl-list">{c.points.map((p) => <li key={p}>{p}</li>)}</ul>
                        <div className="doc-sign-row">
                          <div>Patient Name &amp; Sign: __________________</div>
                          <div>Doctor / Witness Sign: __________________</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {activeTemplate === 'labrx' && (
                  <div className="form-stack">
                    <div className="no-print">
                      <p className="muted small" style={{ marginBottom: 8 }}>
                        <IconTooth size={14} style={{ verticalAlign: -2, marginRight: 4 }} />
                        Click teeth below to auto-fill FDI numbers onto the printable Lab Rx:
                      </p>
                      <FdiToothChart mode="picker" selectedFdis={labRxTeeth} onSelectTooth={toggleRxTooth} />
                    </div>
                    <table className="doc-table">
                      <tbody>
                        <tr>
                          <td><strong>Patient Ref / Initials:</strong> ______________</td>
                          <td><strong>Lab Name:</strong> _______________________</td>
                        </tr>
                        <tr>
                          <td><strong>Tooth Number(s) (FDI):</strong> {labRxTeeth.length ? labRxTeeth.join(', ') : '_______________'}</td>
                          <td><strong>Shade System &amp; Shade:</strong> _______________</td>
                        </tr>
                        <tr>
                          <td><strong>Prosthesis:</strong> ☐ Zirconia &nbsp;☐ E-max &nbsp;☐ PFM &nbsp;☐ Temp &nbsp;☐ Implant</td>
                          <td><strong>Margin / Pontic:</strong> _____________________</td>
                        </tr>
                        <tr>
                          <td><strong>Date Sent:</strong> ____ / ____ / 202__</td>
                          <td><strong>Trial / Final Date Required:</strong> ____ / ____ / 202__</td>
                        </tr>
                        <tr>
                          <td colSpan="2" style={{ height: 84 }}><strong>Doctor Special Instructions / Digital Scan Ref:</strong></td>
                        </tr>
                      </tbody>
                    </table>
                    <div className="doc-sign-row">
                      <div>Doctor Signature &amp; Reg No.: _______________________</div>
                      <div>Lab Technician Sign: _______________________</div>
                    </div>
                  </div>
                )}

                {activeTemplate === 'stock' && (
                  <div className="form-stack">
                    <p className="doc-note">
                      Monthly Fixed Overhead: <strong>{formatINR(calcStats.fixed)}</strong> · Productive Hours: <strong>{calcStats.totalHours} hrs</strong> · Operating Cost: <strong>{formatINR(Math.round(calcStats.breakEvenHr))}/hr</strong>
                    </p>
                    <table className="doc-table">
                      <thead>
                        <tr><th>Item</th><th>Pack Unit</th><th>Suggested Par</th><th>In Stock</th><th>Order Qty</th><th>Note</th></tr>
                      </thead>
                      <tbody>
                        {REORDER_STOCK_TEMPLATE.map((row) => (
                          <tr key={row.item}>
                            <td>{row.item}</td>
                            <td>{row.unit}</td>
                            <td>{row.par}</td>
                            <td></td>
                            <td></td>
                            <td>{row.note}</td>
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
      )}

      {/* Lab Quote Modal */}
      {showLabModal && (
        <div className="modal-backdrop" onClick={() => setShowLabModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2>Request Partner Lab Rate Card</h2>
              <button className="icon-close" onClick={() => setShowLabModal(false)}><IconX size={18} /></button>
            </div>
            <p className="muted small" style={{ marginBottom: 12 }}>
              Share your current monthly crown volume — we connect you with a vetted B2B dental lab partner in your Bengaluru zone.
            </p>
            <form onSubmit={submitLabQuote} className="form-stack">
              <div className="form-grid-2">
                <input placeholder="Your Name *" value={labName} onChange={(e) => setLabName(e.target.value)} required />
                <input placeholder="Clinic Name" value={labClinic} onChange={(e) => setLabClinic(e.target.value)} />
              </div>
              <div className="form-grid-2">
                <input type="tel" placeholder="WhatsApp Number *" value={labPhone} onChange={(e) => setLabPhone(e.target.value)} required />
                <AreaAutocomplete value={labArea} onChange={setLabArea} placeholder="Area / Pin Code *" required />
              </div>
              <label className="input-group">
                <span>Monthly Case Volume</span>
                <select value={labVolume} onChange={(e) => setLabVolume(e.target.value)}>
                  {LAB_SPONSOR_CONFIG.monthlyVolumes.map((v) => <option key={v}>{v}</option>)}
                </select>
              </label>
              <div>
                <span className="field-label">Work Types Needed</span>
                <div className="chip-wrap" style={{ marginTop: 6 }}>
                  {LAB_SPONSOR_CONFIG.workTypes.map((w) => (
                    <button
                      type="button"
                      key={w}
                      className={`chip ${labWorks.includes(w) ? 'chip-active' : ''}`}
                      onClick={() => toggleLabWork(w)}
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </div>
              <button type="submit" className="btn-primary btn-block" disabled={submittingLab}>
                {submittingLab ? 'Submitting...' : 'Send Quote Request'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Survival Pack Request Modal */}
      {showPackModal && (
        <div className="modal-backdrop" onClick={() => setShowPackModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2>Request Survival Pack ({formatINR(SURVIVAL_PACK_CONFIG.price)})</h2>
              <button className="icon-close" onClick={() => setShowPackModal(false)}><IconX size={18} /></button>
            </div>
            <p className="modal-price">
              Submit your order request first, then pay via UPI on WhatsApp. All 4 printable templates unlock once payment is approved.
            </p>
            <form onSubmit={submitPackRequest} className="form-stack">
              <input placeholder="Full Name *" value={packName} onChange={(e) => setPackName(e.target.value)} required />
              <input placeholder="Clinic Name (optional — printed on templates)" value={packClinic} onChange={(e) => setPackClinic(e.target.value)} />
              <input type="tel" placeholder="WhatsApp Number *" value={packPhone} onChange={(e) => setPackPhone(e.target.value)} required />
              <button type="submit" className="btn-primary btn-block" disabled={submittingPack}>
                {submittingPack ? 'Creating Order...' : `Confirm Order Request · ${formatINR(SURVIVAL_PACK_CONFIG.price)}`}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
