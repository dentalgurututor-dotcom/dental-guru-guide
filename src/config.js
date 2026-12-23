// Single place to customize branding, pilot pricing, and WhatsApp handoff.
export const APP_NAME = 'Dental Guru Guide'; // Change here anytime to rebrand everywhere
export const APP_CITY_TAG = 'Bengaluru Pilot';
export const APP_SUBTITLE = 'Small-Batch Clinical Immersion, Geo-Matched Jobs & Verified Clinics';

// Set VITE_ADMIN_PIN in .env.local / Vercel Environment Variables to override.
export const ADMIN_PIN = import.meta.env.VITE_ADMIN_PIN || '2026';

// Set VITE_ORGANIZER_WHATSAPP in .env.local / Vercel (e.g. 919876543210 — digits only).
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

export const COHORT_TYPES = ['cohort_2day', 'cohort_7day', 'observership', 'mentorship', 'specialty_shadowing'];
export const JOB_TYPES = ['job_associate', 'job_visiting_mds'];

export const PACKAGE_PRESETS = {
  cohort_2day: {
    label: '2-Day Weekend Intensive',
    shortLabel: '2-Day Cohort',
    fee: 1499,
    payout: 3500, // Flat payout to clinic for hosting up to 4 observers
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
};

export const ROLE_LABELS = {
  student_intern: 'Final-Year / Intern',
  bds: 'Registered BDS',
  mds: 'MDS Specialist',
  clinic: 'Clinic Owner',
  admin: 'Admin',
};

export const STATUS_COLORS = {
  pending: 'warn',
  approved: 'info',
  paid: 'success',
  completed: 'success',
  cancelled: 'danger',
};

export function hasValidOrganizerWhatsApp() {
  return ORGANIZER_WHATSAPP.length >= 11 && !ORGANIZER_WHATSAPP.includes('X');
}

export function buildWhatsAppUrl(phoneDigits, text) {
  const clean = (phoneDigits || '').replace(/\D/g, '');
  if (!clean || clean.length < 10) return null;
  const full = clean.length === 10 ? `91${clean}` : clean;
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
}

export function normalizePhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  return digits;
}
