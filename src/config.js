// Single place to customize branding, pilot pricing, specialties, and helpers.
export const APP_NAME = 'Dental Guru Guide'; // Change here anytime to rebrand everywhere
export const APP_SHORT_NAME = 'Dental Guru';
export const APP_CITY_TAG = 'Bengaluru Pilot';
export const APP_SUBTITLE = 'Small-Batch Immersion, Jobs, Visiting MDS & Browser Clinic Tools';

// Set VITE_ADMIN_PIN in .env.local / Vercel Environment Variables to override.
export const ADMIN_PIN = import.meta.env.VITE_ADMIN_PIN || '2026';

// Set VITE_ORGANIZER_WHATSAPP in .env.local / Vercel (digits only, e.g. 919876543210).
export const ORGANIZER_WHATSAPP = (import.meta.env.VITE_ORGANIZER_WHATSAPP || '').replace(/\D/g, '');

export const EQUIPMENT_OPTIONS = [
  'Rotary Endo',
  'Zirconia / E-max',
  'Intraoral Scanner',
  'Implants',
  'Soft-Tissue Laser',
  'Clear Aligners',
  'CBCT / RVG',
  'Case Presentation',
];

export const MDS_SPECIALTIES = [
  'Endodontics',
  'Prosthodontics',
  'Orthodontics',
  'Oral & Maxillofacial Surgery',
  'Periodontics',
  'Pedodontics',
  'Implantology',
  'Oral Medicine & Radiology',
];

export const MARKET_CATEGORIES = [
  'Dental Chair',
  'Autoclave / Sterilization',
  'RVG / X-Ray',
  'Endomotor & Apex Locator',
  'Handpieces & Scaler',
  'Clinic Space / Lease',
  'Instruments & Lab',
];

export const MENTOR_CATEGORIES = [
  'Endodontics',
  'Prostho & Crowns',
  'Oral Surgery',
  'Practice Management',
  'Career & Hiring',
  'Equipment Buying',
];

export const COHORT_TYPES = ['cohort_2day', 'cohort_7day', 'observership', 'mentorship', 'specialty_shadowing'];
export const JOB_TYPES = ['job_associate', 'job_visiting_mds', 'job_assistant'];

export const PACKAGE_PRESETS = {
  cohort_2day: {
    label: '2-Day Weekend Intensive',
    shortLabel: '2-Day Cohort',
    fee: 1499,
    payout: 3500,
    payoutNote: '₹3,000–₹4,000 flat for up to 4 observers',
    days: 2,
    maxSeats: 4,
    roles: ['student_intern', 'bds', 'mds'],
    isJob: false,
  },
  cohort_7day: {
    label: '7-Day Private Practice Immersion',
    shortLabel: '7-Day Cohort',
    fee: 2499,
    payout: 5500,
    payoutNote: '₹5,000–₹6,800 flat for up to 4 observers',
    days: 7,
    maxSeats: 4,
    roles: ['student_intern', 'bds', 'mds'],
    isJob: false,
  },
  mentorship: {
    label: '15-Day BDS Practice Mentorship',
    shortLabel: '15-Day Mentorship',
    fee: 4999,
    payout: 3500,
    payoutNote: '₹3,500–₹5,000 per registered mentee',
    days: 15,
    maxSeats: 2,
    roles: ['bds', 'mds'],
    isJob: false,
  },
  job_associate: {
    label: 'BDS Associate Dentist',
    shortLabel: 'BDS Associate',
    fee: 0,
    payout: 0,
    payoutNote: 'Free clinic listing',
    days: 0,
    maxSeats: 1,
    roles: ['bds', 'mds'],
    isJob: true,
  },
  job_visiting_mds: {
    label: 'Visiting MDS Specialist',
    shortLabel: 'Visiting MDS',
    fee: 0,
    payout: 0,
    payoutNote: 'Free clinic listing',
    days: 0,
    maxSeats: 1,
    roles: ['mds'],
    isJob: true,
  },
  job_assistant: {
    label: 'Dental Assistant (Chairside / Front Desk)',
    shortLabel: 'Dental Assistant',
    fee: 0,
    payout: 0,
    payoutNote: 'Free clinic listing',
    days: 0,
    maxSeats: 1,
    roles: ['assistant', 'student_intern', 'bds'],
    isJob: true,
  },
};

export const ROLE_LABELS = {
  student_intern: 'Final-Year / Intern',
  bds: 'Registered BDS',
  mds: 'MDS Specialist',
  clinic: 'Clinic Owner',
  assistant: 'Dental Assistant',
  admin: 'Admin',
};

export function formatINR(val) {
  return `₹${Number(val || 0).toLocaleString('en-IN')}`;
}

export function normalizePhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  return digits;
}

export function hasValidOrganizerWhatsApp() {
  return ORGANIZER_WHATSAPP.length >= 11 && !ORGANIZER_WHATSAPP.includes('X');
}

export function buildWhatsAppUrl(phoneDigits, text) {
  const clean = String(phoneDigits || '').replace(/\D/g, '');
  if (!clean || clean.length < 10) return null;
  const full = clean.length === 10 ? `91${clean}` : clean;
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
}

export function safeHttpUrl(raw) {
  if (!raw) return null;
  try {
    const u = new URL(String(raw).trim());
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.href;
    return null;
  } catch {
    return null;
  }
}

export function csvCell(v) {
  const s = String(v ?? '').replace(/"/g, '""');
  return `"${s}"`;
}

export function downloadCsv(filename, headers, rows) {
  const lines = [headers.map(csvCell).join(',')];
  rows.forEach((r) => lines.push(r.map(csvCell).join(',')));
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function todayIsoDate() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isMissingTableError(err) {
  if (!err) return false;
  const msg = String(err.message || '').toLowerCase();
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    msg.includes('schema cache')
  );
}
