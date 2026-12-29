// Structured data, default responsibility split & sample cards for Off-Peak Chair Rental (Pilot).
// Sample cards are flagged isDemo: true so visitors never confuse them with live verified chairs.

export const RENTAL_INCLUSIONS = [
  'Chair + Suction',
  'Class B Autoclave',
  'Trained Assistant',
  'Basic Disposables / LA',
  'RVG / X-Ray',
  'Surgical / Implant Space',
];

export const RENTAL_PROCEDURE_CATEGORIES = [
  'Impaction / Minor Oral Surgery',
  'Implant Placement',
  'Endodontics / Re-RCT',
  'Crown Prep / Prosthodontics',
  'Orthodontic / Aligner Check',
  'Consultation / Other',
];

export const RENTAL_BILLING_UNITS = [
  { id: 'hour', label: 'Per Hour' },
  { id: 'half_day', label: 'Half-Day Block (3–4 hrs)' },
];

export const DEFAULT_RENTAL_TERMS = `Host Clinic provides: clean premises, working dental chair, suction & compressor, biomedical waste bins, autoclave readiness, and emergency drugs tray. Confirm local KPME / AERB applicability before surgical use.

Visiting Clinician handles: diagnosis, informed consent in their own name (with Council Reg. No. & Day-2 emergency contact), prescriptions, post-op follow-up, specialty motors/kits, malpractice indemnity, and direct patient billing.

Turnaround: leave a 20–30 min sterilization buffer between OPD and rented slots. Fixed slot rent only — no patient records uploaded here.`;

export const RENTAL_NUANCES = [
  {
    title: 'Registration Gate (No Interns / Unverified Visitors)',
    detail: 'Only State Dental Council–registered BDS/MDS doctors can request a chair. Students and interns are blocked from live-patient chair rentals.',
  },
  {
    title: 'Consent, Post-Op & Liability Stay With the Visiting Doctor',
    detail: 'Use informed consent in the visiting doctor’s own name, list their phone for Day-2 bleeding/swelling calls, and confirm active malpractice indemnity.',
  },
  {
    title: '20–30 Min Sterilization Buffer & Explicit Inclusions',
    detail: 'Agree upfront whether autoclave access, trained assistant, RVG shots, or basic LA/sutures are included — and leave a turnaround gap before the next patient.',
  },
  {
    title: 'Fixed Slot Rent + Direct Billing (No Fee-Split Disputes)',
    detail: 'Flat hourly or half-day rent while the visiting clinician bills their own patient keeps accounting cleaner. Confirm GST/tax & Karnataka KPME/AERB rules with a CA or lawyer.',
  },
  {
    title: '0% Pilot Commission (Realistic About Repeat Bypass)',
    detail: 'Hosts and specialists can deal directly after meeting on booking #1 — MAIT Medical AI Tech charges 0% commission during the pilot. Host contact stays hidden until accepted to prevent spam.',
  },
];

export const EXAMPLE_CHAIR_RENTALS = [
  {
    id: 'demo-rental-1',
    isDemo: true,
    clinic_id: 'demo-clinic-1',
    listing_type: 'chair_rental',
    title: 'Off-Peak Surgical Operatory (Sample)',
    description: 'Sample layout: ground-floor operatory suited for third-molar impactions, implant placements, or visiting endodontic sittings.',
    schedule_dates: 'Mon–Fri · 11:30 AM – 3:00 PM',
    student_fee: 0,
    case_tags: ['Chair + Suction', 'Class B Autoclave', 'Trained Assistant', 'Surgical / Implant Space'],
    rental_meta: {
      rate: 900,
      billing_unit: 'hour',
      buffer_mins: 30,
      included: ['Chair + Suction', 'Class B Autoclave', 'Trained Assistant', 'Surgical / Implant Space'],
      terms: DEFAULT_RENTAL_TERMS,
    },
    clinics: {
      id: 'demo-clinic-1',
      clinic_name: 'HSR Layout Multi-Chair Clinic (Sample)',
      branch_label: 'Sector 1',
      area: 'HSR Layout',
      area_key: 'hsr_layout',
      pincode: '560102',
      address: '27th Main Road, Sector 1, HSR Layout (Sample)',
      num_chairs: 3,
      is_verified: false,
    },
  },
  {
    id: 'demo-rental-2',
    isDemo: true,
    clinic_id: 'demo-clinic-2',
    listing_type: 'chair_rental',
    title: 'Half-Day Restorative / Endo Chair (Sample)',
    description: 'Sample layout: suited for visiting prosthodontists or endodontists treating private cases near Koramangala with RVG available on site.',
    schedule_dates: 'Tue, Thu, Sat · 12:00 PM – 3:30 PM',
    student_fee: 0,
    case_tags: ['Chair + Suction', 'Class B Autoclave', 'RVG / X-Ray', 'Basic Disposables / LA'],
    rental_meta: {
      rate: 2200,
      billing_unit: 'half_day',
      buffer_mins: 20,
      included: ['Chair + Suction', 'Class B Autoclave', 'RVG / X-Ray', 'Basic Disposables / LA'],
      terms: DEFAULT_RENTAL_TERMS,
    },
    clinics: {
      id: 'demo-clinic-2',
      clinic_name: 'Koramangala Implant & Scan Centre (Sample)',
      branch_label: '4th Block',
      area: 'Koramangala',
      area_key: 'koramangala',
      pincode: '560034',
      address: '80 Feet Road, 4th Block, Koramangala (Sample)',
      num_chairs: 4,
      is_verified: false,
    },
  },
];

export function formatRentalRate(rentalMeta = {}) {
  const rate = Number(rentalMeta?.rate || 0);
  if (rate <= 0) return 'Discuss Rate';
  const unit = rentalMeta?.billing_unit === 'half_day' ? 'half-day' : 'hr';
  return `₹${rate.toLocaleString('en-IN')}/${unit}`;
}
