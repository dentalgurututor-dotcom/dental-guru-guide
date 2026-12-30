// Single place to customize branding, pilot pricing, specialties, and helpers.
export const APP_NAME = 'MAIT Medical AI Tech'; // Change here anytime to rebrand everywhere
export const APP_SHORT_NAME = 'MAIT';
export const APP_CITY_TAG = 'Bengaluru Pilot';
export const APP_SUBTITLE = 'Small-Batch Immersion, Jobs, Visiting MDS & Browser Clinic Tools';

// Set VITE_ADMIN_PIN in .env.local / Vercel Environment Variables to override.
export const ADMIN_PIN = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_ADMIN_PIN) || '2026';

// Set VITE_ORGANIZER_WHATSAPP in .env.local / Vercel (digits only, e.g. 919876543210).
export const ORGANIZER_WHATSAPP = String((typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_ORGANIZER_WHATSAPP) || '').replace(/\D/g, '');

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
export const RENTAL_TYPES = ['chair_rental'];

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
  chair_rental: {
    label: 'Off-Peak Dental Chair Rental',
    shortLabel: 'Chair Rental',
    fee: 0,
    payout: 0,
    payoutNote: '0% pilot commission — host sets fixed slot rent',
    days: 0,
    maxSeats: 1,
    roles: ['bds', 'mds'],
    isJob: false,
    isRental: true,
  },
};

// Banner real-photo configuration (WebP assets saved in public/banners/photos/).
// To add images for remaining slots (jobs, clinics, market, my-clinic), save the WebP/JPG in
// public/banners/photos/ and put its path or https:// URL here. Empty slots render clean headers (no 404s).
export const USE_REAL_BANNER_PHOTOS = true;
export const BANNER_PHOTO_EXT = 'webp';

export const BANNER_MEDIA_URLS = {
  'hero-hub': '/banners/photos/hero-hub.webp',
  'cohorts': '/banners/photos/cohorts.webp',
  'jobs': '',
  'clinics': '',
  'chair-rental': '/banners/photos/chair-rental.webp',
  'tools': '/banners/photos/tools.webp',
  'learn': '/banners/photos/learn.webp',
  'market': '',
  'my-clinic': '',
};

export function getBannerSrc(key) {
  const val = String(BANNER_MEDIA_URLS[key] || '').trim();
  if (!val) return '';
  if (val.startsWith('/banners/')) return val;
  return safeHttpUrl(val) || '';
}

export function hasBannerPhoto(key) {
  return Boolean(getBannerSrc(key));
}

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

export function safeImageSrc(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  if (s.startsWith('data:image/webp;base64,') && s.length <= 135000) return s;
  return safeHttpUrl(s);
}

export function sanitizeFilterText(raw) {
  return String(raw ?? '').replace(/[,();]/g, ' ').trim();
}

export function csvCell(v) {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  return `"${s.replace(/"/g, '""')}"`;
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


// --- Monetization & Partner Config (V2.2) ---
// Update partnerName once you sign a Bengaluru dental lab sponsor (keep factual & non-misleading).
export const LAB_SPONSOR_CONFIG = {
  enabled: true,
  partnerLabel: 'Partner Lab Slot · Open for Sponsorship',
  headline: 'Need lower Zirconia / E-max lab rates?',
  subcopy: 'Request a direct B2B rate card & pickup quote from a Bengaluru dental lab partner — matched to your monthly crown volume.',
  monthlyVolumes: ['Under 10 crowns/mo', '10–25 crowns/mo', '25–50 crowns/mo', '50+ crowns/mo'],
  workTypes: ['Monolithic Zirconia', 'E-max / Veneers', 'PFM Crowns', 'Implant Prosthetics', 'Clear Aligners', 'Digital IOS Files'],
};

export const SURVIVAL_PACK_CONFIG = {
  planCode: 'pack_299',
  price: 299,
  title: 'Clinic Survival Pack (Digital PDF Kit)',
  subtitle: 'One-time ₹299 · Unlocks in your browser after UPI payment approval.',
  contents: [
    'Post-Op Care Sheets — Extraction, RCT & Scaling (English + ಕನ್ನಡ)',
    'Informed Consent Templates — Extraction, RCT, Crown & Single Implant',
    'Structured Dental Lab Rx Slip (Tooth #, Shade, Material, Margin & Dates)',
    'Monthly Stock Reorder & Break-Even Planner Printable Sheet',
  ],
};

export const ASSISTED_HIRING_PLANS = {
  shortlist_999: {
    code: 'shortlist_999',
    label: 'Curated Shortlist (₹999)',
    amount: 999,
    summary: '3–5 pre-screened, KSDC-verified local BDS/MDS candidates matched to your timings & location via WhatsApp.',
  },
  hire_3500: {
    code: 'hire_3500',
    label: 'Pay-on-Hire Placement (₹3,500)',
    amount: 3500,
    summary: '₹0 upfront — pay ₹3,500 only if a candidate we refer actually joins your clinic.',
  },
};

export const REQUEST_TYPE_LABELS = {
  lab_quote: 'Lab Quote Lead',
  survival_pack: 'Survival Pack',
  assisted_hiring: 'Assisted Hiring',
};


export function isValidIndianMobile(raw) {
  return /^[6-9]\d{9}$/.test(normalizePhone(raw));
}

function bytesToHex(buf) {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

const PBKDF2_ITERATIONS = 210000;

function hexToBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function pbkdf2Hex(password, saltHex, iterations = PBKDF2_ITERATIONS) {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: hexToBytes(saltHex), iterations, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return bytesToHex(derived);
}

// Note: Uses strong PBKDF2-SHA256 (210k iterations) in browser WebCrypto.
// For server-side Argon2id hashing, migrate logins to Supabase Auth / Edge Functions.
export async function hashPassword(password, existingSalt = null, iterations = PBKDF2_ITERATIONS) {
  const salt =
    existingSalt ||
    (() => {
      const saltBytes = new Uint8Array(16);
      crypto.getRandomValues(saltBytes);
      return bytesToHex(saltBytes);
    })();
  const derivedHex = await pbkdf2Hex(password, salt, iterations);
  return `pbkdf2$${iterations}$${salt}$${derivedHex}`;
}

export function needsHashUpgrade(storedHash) {
  return Boolean(storedHash && !String(storedHash).startsWith('pbkdf2$'));
}

export async function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  if (storedHash.startsWith('pbkdf2$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 4) return false;
    const iterations = Number(parts[1]);
    const salt = parts[2];
    const expected = parts[3];
    if (!Number.isFinite(iterations) || iterations < 10000 || !salt || !expected) return false;
    const computed = await pbkdf2Hex(password, salt, iterations);
    return timingSafeEqualStr(computed, expected);
  }
  // Legacy pilot SHA-256 format compatibility (auto-upgraded on next successful login)
  if (!storedHash.includes(':')) return false;
  const [salt, expected] = storedHash.split(':');
  if (!salt || !expected) return false;
  const data = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return timingSafeEqualStr(bytesToHex(digest), expected);
}

// Unicode normalization helper (prevents homograph/duplicate emails & usernames).
export function normalizeIdentity(value, { lowercase = true, maxLen = 160 } = {}) {
  const raw = String(value ?? '').trim().slice(0, maxLen);
  if (!raw) return '';
  const once = raw.normalize('NFC');
  const twice = once.normalize('NFC');
  if (once !== twice) {
    throw new Error('Invalid Unicode characters in input.');
  }
  return lowercase ? once.toLowerCase() : once;
}
