import { useEffect, useMemo, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../supabaseClient';
import { APP_NAME, formatINR } from '../config';

const FALLBACK_TEMPLATES = [
  {
    slug: 'single-implant',
    title: 'Single Implant',
    specialty: 'Prostho',
    summary: 'Permanent titanium root replacement with a natural-looking ceramic crown.',
    treat_now_points: [
      'Preserves adjacent healthy teeth (no grinding)',
      'Helps prevent jawbone shrinkage in the gap',
      'Predictable 2–3 stage healing protocol',
      'Natural chewing strength and aesthetics',
    ],
    wait_6m_points: [
      'Bone volume typically decreases over 6 months',
      'Neighboring teeth may tilt into the space',
      'May require added bone grafting later',
      'Higher total time and cost if delayed',
    ],
    tiers: {
      good: { label: 'Good', name: 'Standard Implant + PFM Crown', price: 28000, desc: 'Economy implant system with metal-fused ceramic crown.' },
      better: { label: 'Better', name: 'Osstem / Standard + Zirconia Crown', price: 36000, desc: 'Proven implant fixture with metal-free monolithic zirconia.' },
      best: { label: 'Best', name: 'Premium Implant + Layered Zirconia', price: 48000, desc: 'Top-tier surface implant, custom abutment, and high-translucency crown.' },
    },
    emi_months: 6,
    default_split_pct: 55,
  },
  {
    slug: 'molar-rct-zirconia',
    title: '2-Visit Molar RCT + Zirconia Crown',
    specialty: 'Endo',
    summary: 'Rotary root canal disinfection sealed with a full-coverage zirconia crown.',
    treat_now_points: [
      'Clears active nerve pain and infection early',
      'Saves your natural molar root structure',
      'Crown shields the tooth from vertical fracture',
      'Usually completed in 2–3 short visits',
    ],
    wait_6m_points: [
      'Infection can spread to the jawbone / abscess',
      'Brittle tooth may fracture beyond repair',
      'May convert into extraction + implant cost',
      'Emergency pain flares become more likely',
    ],
    tiers: {
      good: { label: 'Good', name: 'Rotary RCT + PFM Crown', price: 8500, desc: 'Complete molar RCT with porcelain-fused-to-metal cap.' },
      better: { label: 'Better', name: 'Rotary RCT + Monolithic Zirconia', price: 12500, desc: 'Endodontist-grade RCT with strong metal-free zirconia.' },
      best: { label: 'Best', name: 'Microscope RCT + Premium Zirconia', price: 17500, desc: 'Magnified canal sealing with 5–10 yr warranty layered zirconia.' },
    },
    emi_months: 3,
    default_split_pct: 50,
  },
  {
    slug: 'clear-aligners',
    title: 'Clear Aligners',
    specialty: 'Ortho',
    summary: 'Removable, nearly invisible trays planned digitally for predictable alignment.',
    treat_now_points: [
      'Discrete trays with no metal wires or brackets',
      'Easier brushing and flossing during treatment',
      'Digital 3D preview before starting',
      'Corrects crowding and bite wear early',
    ],
    wait_6m_points: [
      'Crowding often worsens slightly with age',
      'Uneven bite forces can chip front edges',
      'Harder plaque removal increases gum inflammation',
      'Longer tray count needed later',
    ],
    tiers: {
      good: { label: 'Good', name: 'Express / Mild Alignment (Up to 14 trays)', price: 55000, desc: 'Minor spacing or relapse correction with retainers.' },
      better: { label: 'Better', name: 'Standard Dual-Arch Plan', price: 85000, desc: 'Comprehensive alignment with mid-course refinement.' },
      best: { label: 'Best', name: 'Premium Global Aligner + Retainers', price: 135000, desc: 'Flagship aligner brand with full refinements and retainers.' },
    },
    emi_months: 9,
    default_split_pct: 45,
  },
  {
    slug: 'surgical-impaction',
    title: 'Surgical Impaction',
    specialty: 'OMFS',
    summary: 'Safe, atraumatic removal of an impacted wisdom tooth under local anesthesia.',
    treat_now_points: [
      'Prevents repeat swelling and pericoronitis',
      'Protects the neighboring second molar root',
      'Fast, planned recovery on your preferred weekend',
      'Lower risk of deep infection or cyst formation',
    ],
    wait_6m_points: [
      'Repeat painful gum flare-ups and jaw stiffness',
      'Decay can form on the back of the adjacent molar',
      'Food trapping causes persistent bad breath',
      'Can require emergency antibiotics and time off',
    ],
    tiers: {
      good: { label: 'Good', name: 'Routine Surgical Removal', price: 4500, desc: 'Standard flap elevation, sectioning, and suturing.' },
      better: { label: 'Better', name: 'Atraumatic OMFS Extraction', price: 7000, desc: 'Specialist oral surgeon with resorbable sutures and follow-up.' },
      best: { label: 'Best', name: 'Piezo / PRF Healing Protocol', price: 11500, desc: 'Gentle ultrasonic bone work + PRF plug for faster comfort.' },
    },
    emi_months: 3,
    default_split_pct: 60,
  },
];

const TIER_KEYS = ['good', 'better', 'best'];

export default function CaseCloser({ user, myClinic, onSendToDispatch, notify }) {
  const [templates, setTemplates] = useState(FALLBACK_TEMPLATES);
  const [selectedSlug, setSelectedSlug] = useState(FALLBACK_TEMPLATES[0].slug);
  const [selectedTier, setSelectedTier] = useState('better');
  const [showEmi, setShowEmi] = useState(true);
  const [emiMonths, setEmiMonths] = useState(6);
  const [customPrice, setCustomPrice] = useState('');
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [usingFallback, setUsingFallback] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadTemplates() {
      if (!isSupabaseConfigured) return;
      const { data, error } = await supabase
        .from('case_templates')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true });
      if (!active) return;
      if (!error && Array.isArray(data) && data.length > 0) {
        setTemplates(data);
        setSelectedSlug(data[0].slug);
        setEmiMonths(data[0].emi_months || 6);
        setUsingFallback(false);
      } else {
        setUsingFallback(true);
      }
    }
    loadTemplates();
    return () => {
      active = false;
    };
  }, []);

  const currentTemplate = useMemo(
    () => templates.find((t) => t.slug === selectedSlug) || templates[0],
    [templates, selectedSlug]
  );

  const tierObj = currentTemplate?.tiers?.[selectedTier] || currentTemplate?.tiers?.better;
  const effectivePrice = customPrice.trim() !== '' && Number(customPrice) >= 0 ? Number(customPrice) : Number(tierObj?.price || 0);
  const monthlyEmi = emiMonths > 0 ? Math.ceil(effectivePrice / emiMonths) : effectivePrice;
  const splitHalf = Math.ceil(effectivePrice / 2);

  function handleSelectTemplate(tpl) {
    setSelectedSlug(tpl.slug);
    setSelectedTier('better');
    setCustomPrice('');
    setEmiMonths(tpl.emi_months || 6);
  }

  function handleWhatsAppQuote() {
    const clinicTitle = myClinic?.clinic_name || user?.full_name || APP_NAME;
    const areaLabel = myClinic?.area || user?.area || 'Bengaluru';
    const greeting = patientName.trim() ? `Hi ${patientName.trim()},` : 'Hi,';
    const paymentLine = showEmi
      ? `Split-Pay / EMI estimate: ~${formatINR(monthlyEmi)}/mo for ${emiMonths} months (or 2-part split: ${formatINR(splitHalf)} × 2).`
      : 'Payment can be planned across treatment visits.';

    const message = [
      `${greeting}`,
      `Here is your chairside treatment estimate from *${clinicTitle}* (${areaLabel}):`,
      '',
      `*Procedure:* ${currentTemplate.title}`,
      `*Selected Option (${tierObj?.label || selectedTier.toUpperCase()}):* ${tierObj?.name || ''}`,
      `*Estimated Fee:* ${formatINR(effectivePrice)}`,
      paymentLine,
      '',
      'Reply here to confirm your preferred appointment slot.',
    ].join('\n');

    const digits = patientPhone.replace(/\D/g, '');
    const waTarget = digits.length === 10 ? `91${digits}` : digits;
    const url = waTarget
      ? `https://wa.me/${waTarget}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;

    window.open(url, '_blank', 'noopener,noreferrer');
    if (notify) notify('Opened WhatsApp with prefilled quote.');
  }

  function handleNeedsSpecialist() {
    onSendToDispatch({
      case_title: `${currentTemplate.title} — ${tierObj?.name || selectedTier}`,
      specialty: currentTemplate.specialty,
      area: myClinic?.area || user?.area || 'HSR Sector 1',
      quoted_amount: effectivePrice,
      split_pct: currentTemplate.default_split_pct || 50,
      selected_tier: selectedTier,
      notes: patientName.trim() ? `Patient ref: ${patientName.trim()} (presented via Case Closer)` : 'Presented via Case Closer',
    });
  }

  return (
    <section className="panel-card" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <span className="pill-city" style={{ marginBottom: 6, display: 'inline-block' }}>Chairside Presenter</span>
          <h1 style={{ margin: 0 }}>Case Closer</h1>
          <p className="muted small" style={{ marginTop: 4 }}>
            Show options clearly chairside, share a structured quote on WhatsApp, or route the case to a visiting MDS specialist.
          </p>
        </div>
        {usingFallback && (
          <span className="status-pill status-pending">Using built-in templates</span>
        )}
      </div>

      {/* Procedure Selector Pills */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {templates.map((tpl) => {
          const isActive = tpl.slug === currentTemplate.slug;
          return (
            <button
              key={tpl.slug}
              type="button"
              className={isActive ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}
              onClick={() => handleSelectTemplate(tpl)}
              style={{ borderRadius: 999, padding: '8px 14px' }}
            >
              {tpl.title}
            </button>
          );
        })}
      </div>

      {/* Active Procedure Summary */}
      <div style={{ padding: '14px 16px', borderRadius: 12, background: 'var(--bg-soft, rgba(15, 23, 42, 0.04))', border: '1px solid var(--border, #e2e8f0)' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{currentTemplate.title}</h2>
          <span className="status-pill status-approved">{currentTemplate.specialty}</span>
        </div>
        <p className="muted small" style={{ marginTop: 6, marginBottom: 0 }}>{currentTemplate.summary}</p>
      </div>

      {/* Side-by-side: Treat Now vs. Wait 6 Months */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
        <div style={{ padding: 16, borderRadius: 12, border: '1px solid #16a34a', background: 'rgba(22, 163, 74, 0.06)' }}>
          <h3 style={{ margin: '0 0 10px', color: '#15803d', fontSize: '1rem' }}>Treat Now</h3>
          <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {(currentTemplate.treat_now_points || []).map((pt, i) => (
              <li key={i} className="small">{pt}</li>
            ))}
          </ul>
        </div>

        <div style={{ padding: 16, borderRadius: 12, border: '1px solid #d97706', background: 'rgba(217, 119, 6, 0.06)' }}>
          <h3 style={{ margin: '0 0 10px', color: '#b45309', fontSize: '1rem' }}>Wait 6 Months</h3>
          <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {(currentTemplate.wait_6m_points || []).map((pt, i) => (
              <li key={i} className="small">{pt}</li>
            ))}
          </ul>
        </div>
      </div>

      {/* Good / Better / Best Pricing Tiers */}
      <div>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <h3 style={{ margin: 0, fontSize: '1rem' }}>Select Treatment Tier</h3>
          <label className="small" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <input type="checkbox" checked={showEmi} onChange={(e) => setShowEmi(e.target.checked)} />
            Show monthly EMI / split-pay breakdown
          </label>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
          {TIER_KEYS.map((key) => {
            const t = currentTemplate.tiers?.[key];
            if (!t) return null;
            const selected = selectedTier === key;
            const tierEmi = emiMonths > 0 ? Math.ceil(Number(t.price || 0) / emiMonths) : Number(t.price || 0);
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setSelectedTier(key);
                  setCustomPrice('');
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
                  <strong style={{ textTransform: 'uppercase', fontSize: '0.78rem', letterSpacing: '0.04em' }}>
                    {t.label}
                  </strong>
                  {key === 'better' && <span className="status-pill status-approved">Popular</span>}
                </div>
                <div style={{ fontWeight: 700, fontSize: '1.25rem' }}>{formatINR(t.price)}</div>
                <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>{t.name}</div>
                <p className="muted small" style={{ margin: 0 }}>{t.desc}</p>
                {showEmi && (
                  <div className="small" style={{ marginTop: 4, color: 'var(--primary, #0f766e)', fontWeight: 600 }}>
                    ~{formatINR(tierEmi)}/mo × {emiMonths} mos
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Patient Quote & Action Controls */}
      <div style={{ padding: 16, borderRadius: 12, border: '1px solid var(--border, #e2e8f0)', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="form-grid-2">
          <input
            type="text"
            placeholder="Patient Name (optional, e.g. Rohan)"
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
            placeholder={`Custom Quote Override (default ${effectivePrice})`}
            value={customPrice}
            onChange={(e) => setCustomPrice(e.target.value)}
          />
          <select value={emiMonths} onChange={(e) => setEmiMonths(Number(e.target.value))}>
            <option value={3}>Split / EMI over 3 months</option>
            <option value={6}>Split / EMI over 6 months</option>
            <option value={9}>Split / EMI over 9 months</option>
            <option value={12}>Split / EMI over 12 months</option>
          </select>
        </div>

        {showEmi && (
          <p className="muted small" style={{ margin: 0 }}>
            Selected quote: <strong>{formatINR(effectivePrice)}</strong> · ~<strong>{formatINR(monthlyEmi)}/mo</strong> ({emiMonths} mos) or 2-visit split: <strong>{formatINR(splitHalf)} × 2</strong>.
          </p>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button type="button" className="btn-primary" onClick={handleWhatsAppQuote}>
            Send Quote on WhatsApp
          </button>
          <button type="button" className="btn-ghost" onClick={handleNeedsSpecialist}>
            Needs Specialist? → Dispatch
          </button>
        </div>
      </div>
    </section>
  );
}