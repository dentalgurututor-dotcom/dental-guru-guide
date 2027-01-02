import { useEffect, useMemo, useRef, useState } from 'react';
import { APP_NAME, formatINR } from '../config';

const DEFAULT_PROCEDURES = [
  {
    slug: 'root-canal',
    title: 'Root Canal (RCT)',
    specialty: 'Endo',
    summary: 'Removes infected nerve tissue, disinfects the canal, and seals the tooth to save your natural root.',
    effectiveness: '90–95% long-term tooth survival when sealed with a crown.',
    default_split_pct: 50,
    emi_months: 3,
    tiers: {
      good: { label: 'Good', name: 'Rotary RCT + PFM Crown', price: 8500, desc: 'Standard rotary disinfection with metal-fused ceramic cap.' },
      better: { label: 'Better', name: 'Rotary RCT + Zirconia Crown', price: 12500, desc: 'Endodontist-grade seal with strong metal-free zirconia.' },
      best: { label: 'Best', name: 'Microscope RCT + Layered Zirconia', price: 17500, desc: 'High-magnification canal cleaning + warranty aesthetic crown.' },
    },
    timeline: [
      { label: 'Today', treat: { title: 'Infection cleared', detail: 'Pain stops and the natural root stays intact.' }, avoid: { title: 'Deep nerve decay', detail: 'Sensitive to hot/cold; bacteria multiply inside the pulp.' }, costNote: 'Base RCT cost' },
      { label: '6 Months', treat: { title: 'Healed & sealed', detail: 'Normal chewing with zero flare-ups.' }, avoid: { title: 'Abscess & swelling', detail: 'Infection spreads past the root tip into the jawbone.' }, costNote: 'May add antibiotics + emergency care' },
      { label: '1 Year', treat: { title: 'Protected by crown', detail: 'Full bite strength restored.' }, avoid: { title: 'Root fracture risk', detail: 'Brittle tooth cracks; often becomes non-restorable.' }, costNote: '2×–3× higher if extraction + implant needed' },
      { label: '3+ Years', treat: { title: 'Healthy natural tooth', detail: 'Routine checkups only.' }, avoid: { title: 'Tooth loss & bone loss', detail: 'Gap causes neighboring teeth to drift and tilt.' }, costNote: 'Full implant + bone graft territory' },
    ],
  },
  {
    slug: 'cavity-filling',
    title: 'Cavity Filling',
    specialty: 'Endo',
    summary: 'Clears decayed enamel and dentin and bonds a tooth-colored composite seal to stop further damage.',
    effectiveness: '95%+ success in halting early-to-moderate decay.',
    default_split_pct: 40,
    emi_months: 0,
    tiers: {
      good: { label: 'Good', name: 'Standard GIC / Basic Composite', price: 1500, desc: 'Simple seal for small cavities.' },
      better: { label: 'Better', name: 'Nano-Hybrid Composite', price: 2500, desc: 'Durable, shade-matched tooth-colored restoration.' },
      best: { label: 'Best', name: 'Layered Aesthetic / Onlay', price: 4500, desc: 'High-strength sculpted restoration for larger bites.' },
    },
    timeline: [
      { label: 'Today', treat: { title: 'Decay stopped in 20 mins', detail: 'Simple, single-visit tooth-colored seal.' }, avoid: { title: 'Enamel breakdown', detail: 'Food traps easily; mild cold sensitivity begins.' }, costNote: 'Lowest possible cost' },
      { label: '6 Months', treat: { title: 'Strong seal', detail: 'Normal brushing and flossing.' }, avoid: { title: 'Deeper dentin cavity', detail: 'Cavity approaches the nerve; sharper pain on sweets.' }, costNote: 'Larger filling or indirect onlay needed' },
      { label: '1 Year', treat: { title: 'Tooth intact', detail: 'No nerve involvement.' }, avoid: { title: 'Nerve infection', detail: 'Bacteria enter the pulp—now requires a Root Canal.' }, costNote: '3×–5× cost jump (RCT + Crown)' },
      { label: '3+ Years', treat: { title: 'Healthy enamel', detail: 'Simple routine polishing.' }, avoid: { title: 'Severe fracture / tooth loss', detail: 'May require extraction and replacement.' }, costNote: '10×+ cost vs. early filling' },
    ],
  },
  {
    slug: 'dental-crown',
    title: 'Dental Crown',
    specialty: 'Prostho',
    summary: 'A custom-fitted protective cap that covers a weak, cracked, or RCT-treated tooth to prevent splitting.',
    effectiveness: '92–97% protection against vertical tooth fracture over 5–10 years.',
    default_split_pct: 45,
    emi_months: 3,
    tiers: {
      good: { label: 'Good', name: 'PFM Crown (Metal-Ceramic)', price: 4500, desc: 'Strong metal base with tooth-colored ceramic layer.' },
      better: { label: 'Better', name: 'Monolithic Zirconia', price: 8500, desc: 'Metal-free, chip-resistant, great for back molars.' },
      best: { label: 'Best', name: 'E-max / Layered Zirconia', price: 13500, desc: 'Lifelike translucency with multi-year lab warranty.' },
    },
    timeline: [
      { label: 'Today', treat: { title: 'Custom fit & seal', detail: 'Protects fragile walls immediately from chewing stress.' }, avoid: { title: 'Unprotected weak walls', detail: 'Micro-cracks widen every time you bite hard food.' }, costNote: 'Standard crown fee' },
      { label: '6 Months', treat: { title: 'Even bite distribution', detail: 'Safe chewing on both sides.' }, avoid: { title: 'Cusp chip / leak', detail: 'Filling margin loosens; bacteria re-enter the tooth.' }, costNote: 'Repeat buildup + crown needed' },
      { label: '1 Year', treat: { title: 'Sealed & stable', detail: 'Gum line stays healthy around the cap.' }, avoid: { title: 'Vertical tooth split', detail: 'If the crack runs below the gum, the tooth cannot be saved.' }, costNote: 'Extraction + Implant cost' },
      { label: '3+ Years', treat: { title: 'Long-term strength', detail: 'Minimal wear with normal hygiene.' }, avoid: { title: 'Missing tooth & bite shift', detail: 'Opposing tooth over-erupts into the empty space.' }, costNote: 'Complex prosthodontic rebuild' },
    ],
  },
  {
    slug: 'scaling-root-planing',
    title: 'Scaling & Root Planing',
    specialty: 'Endo',
    summary: 'Deep gum cleaning below the gumline to remove hardened tartar and bacteria causing bleeding or loose teeth.',
    effectiveness: '85–90% effective at stopping gum bleeding and stabilizing bone levels.',
    default_split_pct: 40,
    emi_months: 0,
    tiers: {
      good: { label: 'Good', name: 'Full-Mouth Ultrasonic Scaling', price: 1800, desc: 'Removes surface plaque, stains, and calculus.' },
      better: { label: 'Better', name: 'Deep SRP (Per Quadrant / Full)', price: 4500, desc: 'Subgingival root smoothing to shrink gum pockets.' },
      best: { label: 'Best', name: 'SRP + Laser Disinfection', price: 8500, desc: 'Deep cleaning with gentle laser bacterial reduction.' },
    },
    timeline: [
      { label: 'Today', treat: { title: 'Tartar & bacteria cleared', detail: 'Gums feel fresher and inflammation drops within days.' }, avoid: { title: 'Bleeding & bad breath', detail: 'Hardened tartar traps bacteria beneath the gumline.' }, costNote: 'Simple preventive visit' },
      { label: '6 Months', treat: { title: 'Pink, firm gums', detail: 'Pockets tighten back around the tooth.' }, avoid: { title: 'Receding gums', detail: 'Gums pull back, exposing roots to cold sensitivity.' }, costNote: 'Deep SRP required' },
      { label: '1 Year', treat: { title: 'Stable bone support', detail: 'Routine 6-month maintenance keeps it locked in.' }, avoid: { title: 'Periodontal bone loss', detail: 'Supporting bone dissolves; teeth feel slightly loose.' }, costNote: 'Flap surgery / bone graft cost' },
      { label: '3+ Years', treat: { title: 'Healthy lifelong foundation', detail: 'Zero gum disease progression.' }, avoid: { title: 'Loose / lost teeth', detail: 'Multiple teeth may require extraction and dentures/implants.' }, costNote: 'Full-arch rehabilitation risk' },
    ],
  },
  {
    slug: 'single-implant',
    title: 'Single Implant',
    specialty: 'Prostho',
    summary: 'Permanent titanium root replacement with a natural-looking ceramic crown—no grinding of nearby teeth.',
    effectiveness: '95%+ survival rate over 10+ years with proper care.',
    default_split_pct: 55,
    emi_months: 6,
    tiers: {
      good: { label: 'Good', name: 'Standard Implant + PFM Crown', price: 28000, desc: 'Economy implant fixture with metal-fused ceramic crown.' },
      better: { label: 'Better', name: 'Osstem / Standard + Zirconia', price: 36000, desc: 'Proven implant system with metal-free monolithic zirconia.' },
      best: { label: 'Best', name: 'Premium Implant + Layered Zirconia', price: 48000, desc: 'Flagship surface implant, custom abutment, and aesthetic crown.' },
    },
    timeline: [
      { label: 'Today', treat: { title: 'Root placed & protected', detail: 'Locks into existing healthy bone without touching neighbors.' }, avoid: { title: 'Empty gap & shifting force', detail: 'Chewing shifts to the other side; food packs into the gap.' }, costNote: 'Single implant fee' },
      { label: '6 Months', treat: { title: 'Bone fused & crown fitted', detail: 'Looks, feels, and chews like a natural tooth.' }, avoid: { title: 'Jawbone shrinkage', detail: 'Up to 25% bone width can resorb within the first year.' }, costNote: 'May need added bone grafting' },
      { label: '1 Year', treat: { title: 'Full chewing comfort', detail: 'Neighboring teeth stay straight and supported.' }, avoid: { title: 'Tilting & over-eruption', detail: 'Adjacent and opposing teeth drift into the open space.' }, costNote: 'Higher total cost + longer treatment' },
      { label: '3+ Years', treat: { title: 'Permanent tooth solution', detail: 'Brushed and flossed like any natural tooth.' }, avoid: { title: 'Bite collapse & facial changes', detail: 'Cheek/lip support weakens; harder to restore later.' }, costNote: 'Bone graft + ortho space opening needed' },
    ],
  },
];

const TIER_KEYS = ['good', 'better', 'best'];

function getStorageKey(userId) {
  return `mait_case_closer_settings_${userId || 'guest'}`;
}

export default function CaseCloser({ user, myClinic, onSendToDispatch, notify }) {
  const storageKey = getStorageKey(user?.id);
  const backupInputRef = useRef(null);

  // Per-dentist private settings stored strictly on this device
  const [settings, setSettings] = useState(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? JSON.parse(raw) : { customPrices: {}, reviewUrl: '' };
    } catch {
      return { customPrices: {}, reviewUrl: '' };
    }
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      setSettings(raw ? JSON.parse(raw) : { customPrices: {}, reviewUrl: '' });
    } catch {
      setSettings({ customPrices: {}, reviewUrl: '' });
    }
  }, [storageKey]);

  function saveSettings(next) {
    setSettings(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {}
  }

  const [selectedSlug, setSelectedSlug] = useState(DEFAULT_PROCEDURES[0].slug);
  const [selectedTier, setSelectedTier] = useState('better');
  const [timeIndex, setTimeIndex] = useState(0);
  const [patientView, setPatientView] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const [emiMonths, setEmiMonths] = useState(DEFAULT_PROCEDURES[0].emi_months);
  const [customPriceOverride, setCustomPriceOverride] = useState('');
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');

  const currentProc = useMemo(
    () => DEFAULT_PROCEDURES.find((p) => p.slug === selectedSlug) || DEFAULT_PROCEDURES[0],
    [selectedSlug]
  );

  function getTierPrice(slug, tierKey, defaultPrice) {
    const saved = settings.customPrices?.[slug]?.[tierKey];
    return typeof saved === 'number' && saved >= 0 ? saved : defaultPrice;
  }

  const activeTime = currentProc.timeline[timeIndex] || currentProc.timeline[0];
  const tierObj = currentProc.tiers[selectedTier] || currentProc.tiers.better;
  const savedTierPrice = getTierPrice(currentProc.slug, selectedTier, tierObj.price);
  const effectivePrice =
    customPriceOverride.trim() !== '' && Number(customPriceOverride) >= 0
      ? Number(customPriceOverride)
      : savedTierPrice;
  const hasEmi = emiMonths > 0;
  const monthlyEmi = hasEmi ? Math.ceil(effectivePrice / emiMonths) : effectivePrice;

  function handleSelectProc(proc) {
    setSelectedSlug(proc.slug);
    setSelectedTier('better');
    setCustomPriceOverride('');
    setEmiMonths(proc.emi_months);
    setTimeIndex(0);
  }

  function handleUpdatePrice(slug, tierKey, rawVal) {
    const num = Number(rawVal);
    if (rawVal === '' || Number.isNaN(num) || num < 0) return;
    saveSettings({
      ...settings,
      customPrices: {
        ...(settings.customPrices || {}),
        [slug]: {
          ...(settings.customPrices?.[slug] || {}),
          [tierKey]: Math.round(num),
        },
      },
    });
  }

  function handleExportBackup() {
    const blob = new Blob([JSON.stringify({ app: 'MAIT_CaseCloser_Backup', exportedAt: new Date().toISOString(), settings }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mait-case-closer-backup-${(user?.full_name || 'clinic').replace(/\s+/g, '-').toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    if (notify) notify('Backup downloaded. Open it on your phone to restore your prices.');
  }

  function handleImportBackup(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const nextSettings = parsed.settings || parsed;
        if (typeof nextSettings !== 'object') throw new Error('Invalid file');
        saveSettings({
          customPrices: nextSettings.customPrices || {},
          reviewUrl: String(nextSettings.reviewUrl || ''),
        });
        if (notify) notify('Backup restored to this device!');
      } catch {
        if (notify) notify('Invalid backup JSON file.', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function buildWaTarget() {
    const digits = patientPhone.replace(/\D/g, '');
    return digits.length === 10 ? `91${digits}` : digits;
  }

  function handleWhatsAppQuote() {
    const clinicTitle = myClinic?.clinic_name || user?.full_name || APP_NAME;
    const areaLabel = myClinic?.area || user?.area || 'Bengaluru';
    const greeting = patientName.trim() ? `Hi ${patientName.trim()},` : 'Hi,';
    const paymentLine = hasEmi
      ? `Split-Pay / EMI estimate: ~${formatINR(monthlyEmi)}/mo for ${emiMonths} months.`
      : 'Payment option: Full payment (no EMI).';

    const message = [
      greeting,
      `Here is your treatment summary from *${clinicTitle}* (${areaLabel}):`,
      '',
      `*Procedure:* ${currentProc.title}`,
      `*Selected Option (${tierObj.label}):* ${tierObj.name}`,
      `*Estimated Fee:* ${formatINR(effectivePrice)}`,
      paymentLine,
      '',
      `*Why treat early:* ${currentProc.effectiveness}`,
      'Reply here to book your preferred slot.',
    ].join('\n');

    const waTarget = buildWaTarget();
    const url = waTarget
      ? `https://wa.me/${waTarget}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    if (notify) notify('Opened WhatsApp with prefilled quote.');
  }

  function handleWhatsAppReview() {
    const clinicTitle = myClinic?.clinic_name || user?.full_name || 'our clinic';
    const greeting = patientName.trim() ? `Hi ${patientName.trim()},` : 'Hi,';
    const reviewLink = settings.reviewUrl?.trim();
    const message = [
      `${greeting} thank you for visiting *${clinicTitle}* today!`,
      'We hope you had a comfortable experience.',
      reviewLink
        ? `If you have 20 seconds, a quick Google review helps local patients find us:\n${reviewLink}`
        : 'If you have 20 seconds, we would really appreciate a quick Google review of your visit!',
    ].join('\n\n');

    const waTarget = buildWaTarget();
    const url = waTarget
      ? `https://wa.me/${waTarget}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    if (notify) notify('Opened WhatsApp review request from your number.');
  }

  function handleNeedsSpecialist() {
    onSendToDispatch({
      case_title: `${currentProc.title} — ${tierObj.name}`,
      specialty: currentProc.specialty,
      area: myClinic?.area || user?.area || 'HSR Layout',
      quoted_amount: effectivePrice,
      split_pct: currentProc.default_split_pct || 50,
      selected_tier: selectedTier,
      notes: patientName.trim() ? `Patient ref: ${patientName.trim()} (presented via Case Closer)` : 'Presented via Case Closer',
    });
  }

  return (
    <section className="panel-card" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Header */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: patientView ? '1.5rem' : '1.35rem' }}>
            {patientView ? currentProc.title : 'Case Closer'}
          </h1>
          <p className="muted small" style={{ marginTop: 4, marginBottom: 0 }}>
            {patientView
              ? `${myClinic?.clinic_name || 'Your Dental Care Plan'} · ${currentProc.effectiveness}`
              : 'Private to your device & login. Customize your prices, show Patient View, and send quotes or review requests via your own WhatsApp.'}
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {!patientView && (
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => setShowSettings((s) => !s)}
            >
              {showSettings ? 'Close My Settings' : 'My Pricing & Backup'}
            </button>
          )}
          <button
            type="button"
            className={patientView ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}
            onClick={() => {
              setPatientView((v) => !v);
              setShowSettings(false);
            }}
            style={{ borderRadius: 999, padding: '8px 16px', fontWeight: 600 }}
          >
            {patientView ? 'Exit Patient View' : 'Show Patient View'}
          </button>
        </div>
      </div>

      {/* Private Local Settings & Backup Panel */}
      {!patientView && showSettings && (
        <div
          style={{
            padding: 16,
            borderRadius: 12,
            border: '1px solid var(--primary, #0f766e)',
            background: 'rgba(15, 118, 110, 0.04)',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <div>
              <strong>Private Device Storage ({user?.full_name || 'Dentist'})</strong>
              <div className="muted small">
                Saved only on this device—other dentists never see your pricing or review link.
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button type="button" className="btn-ghost btn-sm" onClick={handleExportBackup}>
                Export Backup (.json)
              </button>
              <input
                ref={backupInputRef}
                type="file"
                accept="application/json"
                onChange={handleImportBackup}
                style={{ display: 'none' }}
              />
              <button type="button" className="btn-ghost btn-sm" onClick={() => backupInputRef.current?.click()}>
                Import Backup
              </button>
            </div>
          </div>

          <div>
            <label className="small" style={{ fontWeight: 600, display: 'block', marginBottom: 4 }}>
              Your Clinic Google Review Link
            </label>
            <input
              type="url"
              placeholder="https://g.page/r/YOUR_REVIEW_LINK/review"
              value={settings.reviewUrl || ''}
              onChange={(e) => saveSettings({ ...settings, reviewUrl: e.target.value })}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <strong className="small">Custom Prices for {currentProc.title} (₹)</strong>
            <div className="form-grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
              {TIER_KEYS.map((key) => {
                const t = currentProc.tiers[key];
                const val = getTierPrice(currentProc.slug, key, t.price);
                return (
                  <label key={key} className="small" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span>{t.label} ({t.name.split(' ')[0]})</span>
                    <input
                      type="number"
                      min="0"
                      value={val}
                      onChange={(e) => handleUpdatePrice(currentProc.slug, key, e.target.value)}
                    />
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Procedure Selector (Dentist View Only) */}
      {!patientView && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {DEFAULT_PROCEDURES.map((proc) => (
            <button
              key={proc.slug}
              type="button"
              className={proc.slug === currentProc.slug ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}
              onClick={() => handleSelectProc(proc)}
              style={{ borderRadius: 999, padding: '8px 14px' }}
            >
              {proc.title}
            </button>
          ))}
        </div>
      )}

      {/* Interactive Time-Progression Comparison */}
      <div style={{ padding: 16, borderRadius: 14, border: '1px solid var(--border, #e2e8f0)', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <h3 style={{ margin: 0, fontSize: '1.05rem' }}>What Happens Over Time?</h3>
          <span className="status-pill status-approved">{activeTime.label}</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <input
            type="range"
            min={0}
            max={currentProc.timeline.length - 1}
            step={1}
            value={timeIndex}
            onChange={(e) => setTimeIndex(Number(e.target.value))}
            aria-label="Time progression"
            style={{ width: '100%', accentColor: 'var(--primary, #0f766e)', cursor: 'pointer' }}
          />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
            {currentProc.timeline.map((step, idx) => (
              <button
                key={step.label}
                type="button"
                className={timeIndex === idx ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}
                onClick={() => setTimeIndex(idx)}
                style={{ padding: '6px 4px', fontSize: '0.82rem' }}
              >
                {step.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
          <div style={{ padding: 14, borderRadius: 12, border: '1px solid #16a34a', background: 'rgba(22, 163, 74, 0.06)' }}>
            <div className="small" style={{ color: '#15803d', fontWeight: 700, textTransform: 'uppercase' }}>If Treated ({activeTime.label})</div>
            <div style={{ fontWeight: 700, fontSize: '1.05rem', marginTop: 4 }}>{activeTime.treat.title}</div>
            <p className="small" style={{ margin: '4px 0 0' }}>{activeTime.treat.detail}</p>
          </div>
          <div style={{ padding: 14, borderRadius: 12, border: '1px solid #d97706', background: 'rgba(217, 119, 6, 0.06)' }}>
            <div className="small" style={{ color: '#b45309', fontWeight: 700, textTransform: 'uppercase' }}>If Avoided ({activeTime.label})</div>
            <div style={{ fontWeight: 700, fontSize: '1.05rem', marginTop: 4 }}>{activeTime.avoid.title}</div>
            <p className="small" style={{ margin: '4px 0 0' }}>{activeTime.avoid.detail}</p>
          </div>
        </div>

        <div className="muted small">
          <strong>Cost impact at {activeTime.label}:</strong> {activeTime.costNote}
        </div>
      </div>

      {/* Good / Better / Best Options */}
      <div>
        <h3 style={{ margin: '0 0 10px', fontSize: '1.05rem' }}>Treatment Options</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
          {TIER_KEYS.map((key) => {
            const t = currentProc.tiers[key];
            const tierPrice = getTierPrice(currentProc.slug, key, t.price);
            const selected = selectedTier === key;
            const tierEmi = hasEmi ? Math.ceil(tierPrice / emiMonths) : tierPrice;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setSelectedTier(key);
                  setCustomPriceOverride('');
                }}
                style={{
                  textAlign: 'left',
                  padding: 16,
                  borderRadius: 12,
                  cursor: 'pointer',
                  border: selected ? '2px solid var(--primary, #0f766e)' : '1px solid var(--border, #cbd5e1)',
                  background: selected ? 'rgba(15, 118, 110, 0.06)' : 'transparent',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
                  <strong style={{ textTransform: 'uppercase', fontSize: '0.78rem' }}>{t.label}</strong>
                  {key === 'better' && <span className="status-pill status-approved">Recommended</span>}
                </div>
                <div style={{ fontWeight: 700, fontSize: '1.25rem' }}>{formatINR(tierPrice)}</div>
                <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>{t.name}</div>
                <p className="muted small" style={{ margin: 0 }}>{t.desc}</p>
                <div className="small" style={{ marginTop: 4, color: 'var(--primary, #0f766e)', fontWeight: 600 }}>
                  {hasEmi ? `~${formatINR(tierEmi)}/mo × ${emiMonths} mos` : 'Full payment (No EMI)'}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Action Bar */}
      {patientView ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 10 }}>
          <button type="button" className="btn-primary" onClick={handleWhatsAppQuote}>
            Send Estimate to My WhatsApp
          </button>
        </div>
      ) : (
        <div style={{ padding: 16, borderRadius: 12, border: '1px solid var(--border, #e2e8f0)', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="form-grid-2">
            <input
              type="text"
              placeholder="Patient Name (optional)"
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
            />
            <input
              type="tel"
              placeholder="Patient WhatsApp (10 digits, optional)"
              value={patientPhone}
              onChange={(e) => setPatientPhone(e.target.value)}
            />
          </div>

          <div className="form-grid-2">
            <input
              type="number"
              min="0"
              placeholder={`One-time override (default ${savedTierPrice})`}
              value={customPriceOverride}
              onChange={(e) => setCustomPriceOverride(e.target.value)}
            />
            <select value={emiMonths} onChange={(e) => setEmiMonths(Number(e.target.value))}>
              <option value={0}>No EMI / Full Payment</option>
              <option value={3}>Split / EMI over 3 months</option>
              <option value={6}>Split / EMI over 6 months</option>
              <option value={9}>Split / EMI over 9 months</option>
              <option value={12}>Split / EMI over 12 months</option>
            </select>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button type="button" className="btn-primary" onClick={handleWhatsAppQuote}>
              Send Quote on WhatsApp
            </button>
            <button type="button" className="btn-ghost" onClick={handleWhatsAppReview}>
              Request Google Review
            </button>
            <button type="button" className="btn-ghost" onClick={handleNeedsSpecialist}>
              Needs Specialist? → Dispatch
            </button>
          </div>
        </div>
      )}
    </section>
  );
}