import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../supabaseClient';
import { APP_NAME, formatINR } from '../config';

// Optional: paste a Google Drive / Dropbox folder link once you have your 5 MP4s ready
const VIDEO_PACK_URL = '';

const PROCEDURES = [
  {
    slug: 'root-canal',
    title: 'Root Canal (RCT)',
    specialty: 'Endo',
    summary: 'Removes infected nerve tissue, disinfects the canal, and seals the tooth to save your natural root.',
    effectiveness: '90–95% long-term tooth survival when sealed with a crown.',
    videoHint: 'root-canal.mp4',
    default_split_pct: 50,
    emi_months: 3,
    tiers: {
      good: { label: 'Good', name: 'Rotary RCT + PFM Crown', price: 8500, desc: 'Standard rotary disinfection with metal-fused ceramic cap.' },
      better: { label: 'Better', name: 'Rotary RCT + Zirconia Crown', price: 12500, desc: 'Endodontist-grade seal with strong metal-free zirconia.' },
      best: { label: 'Best', name: 'Microscope RCT + Layered Zirconia', price: 17500, desc: 'High-magnification canal cleaning + warranty aesthetic crown.' },
    },
    timeline: [
      {
        label: 'Today',
        treat: { title: 'Infection cleared', detail: 'Pain stops and the natural root stays intact.' },
        avoid: { title: 'Deep nerve decay', detail: 'Sensitive to hot/cold; bacteria multiply inside the pulp.' },
        costNote: 'Base RCT cost',
      },
      {
        label: '6 Months',
        treat: { title: 'Healed & sealed', detail: 'Normal chewing with zero flare-ups.' },
        avoid: { title: 'Abscess & swelling', detail: 'Infection spreads past the root tip into the jawbone.' },
        costNote: 'May add antibiotics + emergency care',
      },
      {
        label: '1 Year',
        treat: { title: 'Protected by crown', detail: 'Full bite strength restored.' },
        avoid: { title: 'Root fracture risk', detail: 'Brittle tooth cracks; often becomes non-restorable.' },
        costNote: '2×–3× higher if extraction + implant needed',
      },
      {
        label: '3+ Years',
        treat: { title: 'Healthy natural tooth', detail: 'Routine checkups only.' },
        avoid: { title: 'Tooth loss & bone loss', detail: 'Gap causes neighboring teeth to drift and tilt.' },
        costNote: 'Full implant + bone graft territory',
      },
    ],
  },
  {
    slug: 'cavity-filling',
    title: 'Cavity Filling',
    specialty: 'Endo',
    summary: 'Clears decayed enamel and dentin and bonds a tooth-colored composite seal to stop further damage.',
    effectiveness: '95%+ success in halting early-to-moderate decay.',
    videoHint: 'cavity-filling.mp4',
    default_split_pct: 40,
    emi_months: 3,
    tiers: {
      good: { label: 'Good', name: 'Standard GIC / Basic Composite', price: 1500, desc: 'Simple seal for small cavities.' },
      better: { label: 'Better', name: 'Nano-Hybrid Composite', price: 2500, desc: 'Durable, shade-matched tooth-colored restoration.' },
      best: { label: 'Best', name: 'Layered Aesthetic / Onlay', price: 4500, desc: 'High-strength sculpted restoration for larger bites.' },
    },
    timeline: [
      {
        label: 'Today',
        treat: { title: 'Decay stopped in 20 mins', detail: 'Simple, single-visit tooth-colored seal.' },
        avoid: { title: 'Enamel breakdown', detail: 'Food traps easily; mild cold sensitivity begins.' },
        costNote: 'Lowest possible cost',
      },
      {
        label: '6 Months',
        treat: { title: 'Strong seal', detail: 'Normal brushing and flossing.' },
        avoid: { title: 'Deeper dentin cavity', detail: 'Cavity approaches the nerve; sharper pain on sweets.' },
        costNote: 'Larger filling or indirect onlay needed',
      },
      {
        label: '1 Year',
        treat: { title: 'Tooth intact', detail: 'No nerve involvement.' },
        avoid: { title: 'Nerve infection', detail: 'Bacteria enter the pulp—now requires a Root Canal.' },
        costNote: '3×–5× cost jump (RCT + Crown)',
      },
      {
        label: '3+ Years',
        treat: { title: 'Healthy enamel', detail: 'Simple routine polishing.' },
        avoid: { title: 'Severe fracture / tooth loss', detail: 'May require extraction and replacement.' },
        costNote: '10×+ cost vs. early filling',
      },
    ],
  },
  {
    slug: 'dental-crown',
    title: 'Dental Crown',
    specialty: 'Prostho',
    summary: 'A custom-fitted protective cap that covers a weak, cracked, or RCT-treated tooth to prevent splitting.',
    effectiveness: '92–97% protection against vertical tooth fracture over 5–10 years.',
    videoHint: 'dental-crown.mp4',
    default_split_pct: 45,
    emi_months: 3,
    tiers: {
      good: { label: 'Good', name: 'PFM Crown (Metal-Ceramic)', price: 4500, desc: 'Strong metal base with tooth-colored ceramic layer.' },
      better: { label: 'Better', name: 'Monolithic Zirconia', price: 8500, desc: 'Metal-free, chip-resistant, great for back molars.' },
      best: { label: 'Best', name: 'E-max / Layered Zirconia', price: 13500, desc: 'Lifelike translucency with multi-year lab warranty.' },
    },
    timeline: [
      {
        label: 'Today',
        treat: { title: 'Custom fit & seal', detail: 'Protects fragile walls immediately from chewing stress.' },
        avoid: { title: 'Unprotected weak walls', detail: 'Micro-cracks widen every time you bite hard food.' },
        costNote: 'Standard crown fee',
      },
      {
        label: '6 Months',
        treat: { title: 'Even bite distribution', detail: 'Safe chewing on both sides.' },
        avoid: { title: 'Cusp chip / leak', detail: 'Filling margin loosens; bacteria re-enter the tooth.' },
        costNote: 'Repeat buildup + crown needed',
      },
      {
        label: '1 Year',
        treat: { title: 'Sealed & stable', detail: 'Gum line stays healthy around the cap.' },
        avoid: { title: 'Vertical tooth split', detail: 'If the crack runs below the gum, the tooth cannot be saved.' },
        costNote: 'Extraction + Implant cost',
      },
      {
        label: '3+ Years',
        treat: { title: 'Long-term strength', detail: 'Minimal wear with normal hygiene.' },
        avoid: { title: 'Missing tooth & bite shift', detail: 'Opposing tooth over-erupts into the empty space.' },
        costNote: 'Complex prosthodontic rebuild',
      },
    ],
  },
  {
    slug: 'scaling-root-planing',
    title: 'Scaling & Root Planing',
    specialty: 'Endo',
    summary: 'Deep gum cleaning below the gumline to remove hardened tartar and bacteria causing bleeding or loose teeth.',
    effectiveness: '85–90% effective at stopping gum bleeding and stabilizing bone levels.',
    videoHint: 'scaling-root-planing.mp4',
    default_split_pct: 40,
    emi_months: 3,
    tiers: {
      good: { label: 'Good', name: 'Full-Mouth Ultrasonic Scaling', price: 1800, desc: 'Removes surface plaque, stains, and calculus.' },
      better: { label: 'Better', name: 'Deep SRP (Per Quadrant / Full)', price: 4500, desc: 'Subgingival root smoothing to shrink gum pockets.' },
      best: { label: 'Best', name: 'SRP + Laser Disinfection', price: 8500, desc: 'Deep cleaning with gentle laser bacterial reduction.' },
    },
    timeline: [
      {
        label: 'Today',
        treat: { title: 'Tartar & bacteria cleared', detail: 'Gums feel fresher and inflammation drops within days.' },
        avoid: { title: 'Bleeding & bad breath', detail: 'Hardened tartar traps bacteria beneath the gumline.' },
        costNote: 'Simple preventive visit',
      },
      {
        label: '6 Months',
        treat: { title: 'Pink, firm gums', detail: 'Pockets tighten back around the tooth.' },
        avoid: { title: 'Receding gums', detail: 'Gums pull back, exposing roots to cold sensitivity.' },
        costNote: 'Deep SRP required',
      },
      {
        label: '1 Year',
        treat: { title: 'Stable bone support', detail: 'Routine 6-month maintenance keeps it locked in.' },
        avoid: { title: 'Periodontal bone loss', detail: 'Supporting bone dissolves; teeth feel slightly loose.' },
        costNote: 'Flap surgery / bone graft cost',
      },
      {
        label: '3+ Years',
        treat: { title: 'Healthy lifelong foundation', detail: 'Zero gum disease progression.' },
        avoid: { title: 'Loose / lost teeth', detail: 'Multiple teeth may require extraction and dentures/implants.' },
        costNote: 'Full-arch rehabilitation risk',
      },
    ],
  },
  {
    slug: 'single-implant',
    title: 'Single Implant',
    specialty: 'Prostho',
    summary: 'Permanent titanium root replacement with a natural-looking ceramic crown—no grinding of nearby teeth.',
    effectiveness: '95%+ survival rate over 10+ years with proper care.',
    videoHint: 'single-implant.mp4',
    default_split_pct: 55,
    emi_months: 6,
    tiers: {
      good: { label: 'Good', name: 'Standard Implant + PFM Crown', price: 28000, desc: 'Economy implant fixture with metal-fused ceramic crown.' },
      better: { label: 'Better', name: 'Osstem / Standard + Zirconia', price: 36000, desc: 'Proven implant system with metal-free monolithic zirconia.' },
      best: { label: 'Best', name: 'Premium Implant + Layered Zirconia', price: 48000, desc: 'Flagship surface implant, custom abutment, and aesthetic crown.' },
    },
    timeline: [
      {
        label: 'Today',
        treat: { title: 'Root placed & protected', detail: 'Locks into existing healthy bone without touching neighbors.' },
        avoid: { title: 'Empty gap & shifting force', detail: 'Chewing shifts to the other side; food packs into the gap.' },
        costNote: 'Single implant fee',
      },
      {
        label: '6 Months',
        treat: { title: 'Bone fused & crown fitted', detail: 'Looks, feels, and chews like a natural tooth.' },
        avoid: { title: 'Jawbone shrinkage', detail: 'Up to 25% bone width can resorb within the first year.' },
        costNote: 'May need added bone grafting',
      },
      {
        label: '1 Year',
        treat: { title: 'Full chewing comfort', detail: 'Neighboring teeth stay straight and supported.' },
        avoid: { title: 'Tilting & over-eruption', detail: 'Adjacent and opposing teeth drift into the open space.' },
        costNote: 'Higher total cost + longer treatment',
      },
      {
        label: '3+ Years',
        treat: { title: 'Permanent tooth solution', detail: 'Brushed and flossed like any natural tooth.' },
        avoid: { title: 'Bite collapse & facial changes', detail: 'Cheek/lip support weakens; harder to restore later.' },
        costNote: 'Bone graft + ortho space opening needed',
      },
    ],
  },
];

const TIER_KEYS = ['good', 'better', 'best'];

export default function CaseCloser({ user, myClinic, onSendToDispatch, notify }) {
  const [selectedSlug, setSelectedSlug] = useState(PROCEDURES[0].slug);
  const [selectedTier, setSelectedTier] = useState('better');
  const [timeIndex, setTimeIndex] = useState(0); // 0=Today, 1=6m, 2=1y, 3=3+y
  const [patientView, setPatientView] = useState(false);

  const [showEmi, setShowEmi] = useState(true);
  const [emiMonths, setEmiMonths] = useState(PROCEDURES[0].emi_months);
  const [customPrice, setCustomPrice] = useState('');
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');

  // Local video URLs mapped per procedure slug (never uploaded anywhere)
  const [localVideos, setLocalVideos] = useState({});
  const fileInputRef = useRef(null);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      Object.values(localVideos).forEach((entry) => {
        if (entry?.url) URL.revokeObjectURL(entry.url);
      });
    };
  }, []);

  const currentProc = useMemo(
    () => PROCEDURES.find((p) => p.slug === selectedSlug) || PROCEDURES[0],
    [selectedSlug]
  );

  const activeTime = currentProc.timeline[timeIndex] || currentProc.timeline[0];
  const tierObj = currentProc.tiers[selectedTier] || currentProc.tiers.better;
  const effectivePrice =
    customPrice.trim() !== '' && Number(customPrice) >= 0 ? Number(customPrice) : Number(tierObj.price || 0);
  const monthlyEmi = emiMonths > 0 ? Math.ceil(effectivePrice / emiMonths) : effectivePrice;
  const activeVideo = localVideos[currentProc.slug];

  function handleSelectProc(proc) {
    setSelectedSlug(proc.slug);
    setSelectedTier('better');
    setCustomPrice('');
    setEmiMonths(proc.emi_months || 3);
    setTimeIndex(0);
  }

  function handleVideoFilePick(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (activeVideo?.url) URL.revokeObjectURL(activeVideo.url);
    const url = URL.createObjectURL(file);
    setLocalVideos((prev) => ({
      ...prev,
      [currentProc.slug]: { url, name: file.name },
    }));
    if (notify) notify(`Loaded local video: ${file.name}`);
    e.target.value = '';
  }

  function handleRemoveVideo() {
    if (activeVideo?.url) URL.revokeObjectURL(activeVideo.url);
    setLocalVideos((prev) => {
      const next = { ...prev };
      delete next[currentProc.slug];
      return next;
    });
  }

  function handleWhatsAppQuote() {
    const clinicTitle = myClinic?.clinic_name || user?.full_name || APP_NAME;
    const areaLabel = myClinic?.area || user?.area || 'Bengaluru';
    const greeting = patientName.trim() ? `Hi ${patientName.trim()},` : 'Hi,';
    const paymentLine = showEmi
      ? `Split-Pay / EMI estimate: ~${formatINR(monthlyEmi)}/mo for ${emiMonths} months.`
      : 'Payment can be planned across treatment visits.';

    const message = [
      `${greeting}`,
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
      case_title: `${currentProc.title} — ${tierObj.name}`,
      specialty: currentProc.specialty,
      area: myClinic?.area || user?.area || 'HSR Sector 1',
      quoted_amount: effectivePrice,
      split_pct: currentProc.default_split_pct || 50,
      selected_tier: selectedTier,
      notes: patientName.trim() ? `Patient ref: ${patientName.trim()} (presented via Case Closer)` : 'Presented via Case Closer',
    });
  }

  return (
    <section className="panel-card" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Top Bar: Dentist Mode vs. Clean Patient View */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: patientView ? '1.5rem' : '1.35rem' }}>
            {patientView ? currentProc.title : 'Case Closer'}
          </h1>
          <p className="muted small" style={{ marginTop: 4, marginBottom: 0 }}>
            {patientView
              ? `${myClinic?.clinic_name || 'Your Dental Care Plan'} · ${currentProc.effectiveness}`
              : 'Pick a procedure, load a local video if saved, and switch to Patient View when turning the screen.'}
          </p>
        </div>

        <button
          type="button"
          className={patientView ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}
          onClick={() => setPatientView((v) => !v)}
          style={{ borderRadius: 999, padding: '8px 16px', fontWeight: 600 }}
        >
          {patientView ? 'Exit Patient View' : 'Show Patient View'}
        </button>
      </div>

      {/* Procedure Selector (Dentist View Only) */}
      {!patientView && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {PROCEDURES.map((proc) => (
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

      {/* Local Procedure Video Card */}
      <div
        style={{
          padding: 16,
          borderRadius: 14,
          border: '1px solid var(--border, #e2e8f0)',
          background: 'var(--bg-soft, rgba(15, 23, 42, 0.03))',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div>
            <strong style={{ fontSize: '0.98rem' }}>Procedure Walkthrough Video</strong>
            <div className="muted small">
              {activeVideo
                ? `Playing locally: ${activeVideo.name} (zero internet data used)`
                : `Plays straight from your device (${currentProc.videoHint}) — keeps the website fast.`}
            </div>
          </div>

          {!patientView && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <input
                ref={fileInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                onChange={handleVideoFilePick}
                style={{ display: 'none' }}
              />
              <button
                type="button"
                className="btn-primary btn-sm"
                onClick={() => fileInputRef.current?.click()}
              >
                {activeVideo ? 'Replace Video' : 'Load Local Video'}
              </button>
              {activeVideo && (
                <button type="button" className="btn-ghost btn-sm" onClick={handleRemoveVideo}>
                  Clear
                </button>
              )}
              {VIDEO_PACK_URL && (
                <a
                  href={VIDEO_PACK_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-ghost btn-sm"
                  style={{ textDecoration: 'none' }}
                >
                  Download Pack
                </a>
              )}
            </div>
          )}
        </div>

        {activeVideo ? (
          <video
            key={activeVideo.url}
            src={activeVideo.url}
            controls
            playsInline
            style={{ width: '100%', maxHeight: 340, borderRadius: 10, background: '#000' }}
          />
        ) : (
          <div
            style={{
              padding: '22px 16px',
              textAlign: 'center',
              borderRadius: 10,
              border: '1px dashed var(--border, #cbd5e1)',
              color: 'var(--muted, #64748b)',
            }}
          >
            <div style={{ fontWeight: 600, marginBottom: 4 }}>No local video loaded for {currentProc.title}</div>
            <div className="small">
              {patientView
                ? 'Ask your dentist to play the procedure clip.'
                : 'Click "Load Local Video" above to pick an .mp4 or .webm stored on this laptop/tablet.'}
            </div>
          </div>
        )}
      </div>

      {/* Interactive Time-Progression Comparison */}
      <div
        style={{
          padding: 16,
          borderRadius: 14,
          border: '1px solid var(--border, #e2e8f0)',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <h3 style={{ margin: 0, fontSize: '1.05rem' }}>What Happens Over Time?</h3>
          <span className="status-pill status-approved">{activeTime.label}</span>
        </div>

        {/* Time Slider + Step Buttons */}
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

        {/* Side-by-Side Outcome Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
          <div style={{ padding: 14, borderRadius: 12, border: '1px solid #16a34a', background: 'rgba(22, 163, 74, 0.06)' }}>
            <div className="small" style={{ color: '#15803d', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              If Treated ({activeTime.label})
            </div>
            <div style={{ fontWeight: 700, fontSize: '1.05rem', marginTop: 4 }}>{activeTime.treat.title}</div>
            <p className="small" style={{ margin: '4px 0 0' }}>{activeTime.treat.detail}</p>
          </div>

          <div style={{ padding: 14, borderRadius: 12, border: '1px solid #d97706', background: 'rgba(217, 119, 6, 0.06)' }}>
            <div className="small" style={{ color: '#b45309', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              If Avoided ({activeTime.label})
            </div>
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
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Treatment Options</h3>
          {!patientView && (
            <label className="small" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <input type="checkbox" checked={showEmi} onChange={(e) => setShowEmi(e.target.checked)} />
              Show monthly split-pay
            </label>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
          {TIER_KEYS.map((key) => {
            const t = currentProc.tiers[key];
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
                  {key === 'better' && <span className="status-pill status-approved">Recommended</span>}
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

      {/* Action Bar: Dentist Controls hidden cleanly in Patient View */}
      {patientView ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 10, paddingTop: 4 }}>
          <button type="button" className="btn-primary" onClick={handleWhatsAppQuote}>
            Send This Estimate to My WhatsApp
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
              placeholder={`Custom Fee Override (default ${effectivePrice})`}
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

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button type="button" className="btn-primary" onClick={handleWhatsAppQuote}>
              Send Quote on WhatsApp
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