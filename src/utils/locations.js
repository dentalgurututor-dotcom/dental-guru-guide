// Pure JS Canonical Locality Normalization, Fuzzy Spell-Check & Clinic Disambiguation.
// Prevents duplicate zone pills like "Hsr Layout" vs "HSR Layout" vs "Kormangla" vs "Koramangala",
// while ALWAYS keeping distinct dental clinic records (even with the same name) completely separate.

export const BENGALURU_LOCALITIES = [
  { key: 'hsr_layout', name: 'HSR Layout', primaryPincode: '560102', aliases: ['hsr', 'hsr lyt', 'h s r', 'h s r layout', 'hsr layout', 'hosur sarjapur road layout'] },
  { key: 'koramangala', name: 'Koramangala', primaryPincode: '560034', aliases: ['kormangala', 'koramangla', 'kormangla', 'kora', 'koramangala layout'] },
  { key: 'indiranagar', name: 'Indiranagar', primaryPincode: '560038', aliases: ['indranagar', 'indiranagr', 'indira nagar', 'indra nagar', 'indranagr'] },
  { key: 'btm_layout', name: 'BTM Layout', primaryPincode: '560076', aliases: ['btm', 'b t m', 'b t m layout', 'btm lyt', 'btm 1st', 'btm 2nd'] },
  { key: 'bellandur', name: 'Bellandur', primaryPincode: '560103', aliases: ['belandur', 'bellendur', 'bellandoor', 'belandoor'] },
  { key: 'jayanagar', name: 'Jayanagar', primaryPincode: '560041', aliases: ['jaya nagar', 'jayanagr', 'jaynagar'] },
  { key: 'jp_nagar', name: 'JP Nagar', primaryPincode: '560078', aliases: ['jpnagar', 'j p nagar', 'jp ngr', 'jayaprakash nagar', 'jp nagar'] },
  { key: 'whitefield', name: 'Whitefield', primaryPincode: '560066', aliases: ['whitfield', 'whitefeild', 'white field'] },
  { key: 'marathahalli', name: 'Marathahalli', primaryPincode: '560037', aliases: ['marathalli', 'marthahalli', 'marathahali', 'marthalli'] },
  { key: 'electronic_city', name: 'Electronic City', primaryPincode: '560100', aliases: ['ecity', 'e city', 'electronics city', 'eletronic city'] },
  { key: 'sarjapur_road', name: 'Sarjapur Road', primaryPincode: '560035', aliases: ['sarjapur', 'sarjapura', 'sarjapur rd', 'sarjapura road'] },
  { key: 'malleshwaram', name: 'Malleshwaram', primaryPincode: '560003', aliases: ['malleswaram', 'maleswaram', 'malleshwar', 'malleshwaram west'] },
  { key: 'rajajinagar', name: 'Rajajinagar', primaryPincode: '560010', aliases: ['rajaji nagar', 'rajajinagr', 'rajajingar'] },
  { key: 'hebbal', name: 'Hebbal', primaryPincode: '560024', aliases: ['hebal', 'hebbala'] },
  { key: 'yelahanka', name: 'Yelahanka', primaryPincode: '560064', aliases: ['yelahank', 'yelhanka', 'yelahanka new town'] },
  { key: 'banashankari', name: 'Banashankari', primaryPincode: '560070', aliases: ['banashnkari', 'banshankari', 'bsk', 'banasankari'] },
  { key: 'basavanagudi', name: 'Basavanagudi', primaryPincode: '560004', aliases: ['basavangudi', 'basvanagudi', 'basavanagudy'] },
  { key: 'bannerghatta_road', name: 'Bannerghatta Road', primaryPincode: '560076', aliases: ['bannerghatta', 'banerghatta', 'bg road', 'bannerghatta rd'] },
  { key: 'bommanahalli', name: 'Bommanahalli', primaryPincode: '560068', aliases: ['bommanahali', 'bomanahalli', 'bomnahalli'] },
  { key: 'madiwala', name: 'Madiwala', primaryPincode: '560068', aliases: ['madivala', 'madiwal'] },
  { key: 'kalyan_nagar', name: 'Kalyan Nagar', primaryPincode: '560043', aliases: ['kalyannagar', 'kalyan ngr', 'kalyana nagar'] },
  { key: 'hrbr_layout', name: 'HRBR Layout', primaryPincode: '560043', aliases: ['hrbr', 'h r b r', 'hrbr lyt'] },
  { key: 'hbr_layout', name: 'HBR Layout', primaryPincode: '560043', aliases: ['hbr', 'h b r', 'hbr lyt'] },
  { key: 'banaswadi', name: 'Banaswadi', primaryPincode: '560043', aliases: ['banasavadi', 'banswadi', 'banaswadi main'] },
  { key: 'rt_nagar', name: 'RT Nagar', primaryPincode: '560032', aliases: ['rtnagar', 'r t nagar', 'rt ngr'] },
  { key: 'cv_raman_nagar', name: 'CV Raman Nagar', primaryPincode: '560093', aliases: ['cv raman', 'c v raman nagar', 'cvraman nagar'] },
  { key: 'vijayanagar', name: 'Vijayanagar', primaryPincode: '560040', aliases: ['vijaya nagar', 'vijayanagr'] },
  { key: 'yeshwanthpur', name: 'Yeshwanthpur', primaryPincode: '560022', aliases: ['yeshwantpur', 'yeshwanthpura', 'yeshwantpura'] },
  { key: 'peenya', name: 'Peenya', primaryPincode: '560058', aliases: ['peenya industrial area'] },
  { key: 'kengeri', name: 'Kengeri', primaryPincode: '560060', aliases: ['kengeri satellite town'] },
  { key: 'rr_nagar', name: 'RR Nagar', primaryPincode: '560098', aliases: ['rrnagar', 'r r nagar', 'rajarajeshwari nagar', 'rajarajeshwarinagar'] },
  { key: 'uttarahalli', name: 'Uttarahalli', primaryPincode: '560061', aliases: ['uttarahali', 'utharahalli'] },
  { key: 'domlur', name: 'Domlur', primaryPincode: '560071', aliases: ['domalur', 'domloor'] },
  { key: 'ejipura', name: 'Ejipura', primaryPincode: '560047', aliases: ['egipura', 'ejipura'] },
  { key: 'ulsoor', name: 'Ulsoor', primaryPincode: '560008', aliases: ['halasuru', 'ulsore'] },
  { key: 'mg_road', name: 'MG Road', primaryPincode: '560001', aliases: ['m g road', 'mahatma gandhi road', 'mg rd'] },
  { key: 'shivajinagar', name: 'Shivajinagar', primaryPincode: '560051', aliases: ['shivaji nagar', 'shivajinagr'] },
  { key: 'frazer_town', name: 'Frazer Town', primaryPincode: '560005', aliases: ['fraser town', 'pulakeshinagar', 'frazer twn'] },
  { key: 'benson_town', name: 'Benson Town', primaryPincode: '560046', aliases: ['bensontown', 'benson twn'] },
  { key: 'kr_puram', name: 'KR Puram', primaryPincode: '560036', aliases: ['k r puram', 'krpuram', 'krishnarajapuram'] },
  { key: 'mahadevapura', name: 'Mahadevapura', primaryPincode: '560048', aliases: ['mahadevpura', 'mahadevpuram'] },
  { key: 'brookefield', name: 'Brookefield', primaryPincode: '560037', aliases: ['brookfield', 'brooke field', 'brook field'] },
  { key: 'varthur', name: 'Varthur', primaryPincode: '560087', aliases: ['varthoor'] },
  { key: 'kadugodi', name: 'Kadugodi', primaryPincode: '560067', aliases: ['kadugody'] },
  { key: 'basaveshwar_nagar', name: 'Basaveshwar Nagar', primaryPincode: '560079', aliases: ['basaveshwaranagar', 'basaveshwara nagar'] },
  { key: 'sadashivanagar', name: 'Sadashivanagar', primaryPincode: '560080', aliases: ['sadashiva nagar', 'sadashivnagar'] },
  { key: 'richmond_town', name: 'Richmond Town', primaryPincode: '560025', aliases: ['richmond rd', 'richmond road', 'richmond'] },
  { key: 'shanthi_nagar', name: 'Shanthi Nagar', primaryPincode: '560027', aliases: ['shanthinagar', 'shanti nagar'] },
  { key: 'nagarbhavi', name: 'Nagarbhavi', primaryPincode: '560072', aliases: ['nagarabhavi', 'nagarbavi'] },
  { key: 'kasavanahalli', name: 'Kasavanahalli', primaryPincode: '560035', aliases: ['kasavanahali', 'kasavanhalli'] },
  { key: 'haralur', name: 'Haralur', primaryPincode: '560102', aliases: ['haralur road', 'harlur', 'harlur road'] },
  { key: 'kudlu', name: 'Kudlu', primaryPincode: '560068', aliases: ['kudlu gate', 'koodlu'] },
];

// Fallback map used ONLY when typed area text is blank or unrecognized
const PINCODE_TO_KEY = {
  '560102': 'hsr_layout',
  '560034': 'koramangala',
  '560095': 'koramangala',
  '560038': 'indiranagar',
  '560103': 'bellandur',
  '560066': 'whitefield',
  '560037': 'marathahalli',
  '560100': 'electronic_city',
  '560003': 'malleshwaram',
  '560010': 'rajajinagar',
  '560024': 'hebbal',
  '560064': 'yelahanka',
  '560041': 'jayanagar',
  '560011': 'jayanagar',
  '560078': 'jp_nagar',
  '560070': 'banashankari',
  '560085': 'banashankari',
  '560004': 'basavanagudi',
  '560035': 'sarjapur_road',
  '560001': 'mg_road',
  '560051': 'shivajinagar',
  '560093': 'cv_raman_nagar',
  '560032': 'rt_nagar',
  '560040': 'vijayanagar',
  '560022': 'yeshwanthpur',
  '560058': 'peenya',
  '560060': 'kengeri',
  '560098': 'rr_nagar',
  '560061': 'uttarahalli',
  '560071': 'domlur',
  '560008': 'ulsoor',
  '560047': 'ejipura',
  '560036': 'kr_puram',
  '560048': 'mahadevapura',
  '560087': 'varthur',
  '560067': 'kadugodi',
  '560079': 'basaveshwar_nagar',
  '560080': 'sadashivanagar',
  '560025': 'richmond_town',
  '560027': 'shanthi_nagar',
  '560072': 'nagarbhavi',
  '560076': 'btm_layout',
  '560029': 'btm_layout',
  '560068': 'bommanahalli',
  '560043': 'kalyan_nagar',
  '560005': 'frazer_town',
  '560046': 'benson_town',
};

const UPPERCASE_ACRONYMS = new Set([
  'HSR', 'BTM', 'JP', 'MG', 'RT', 'RR', 'KR', 'CV', 'HBR', 'HRBR', 'HAL', 'BEL', 'BDA', 'KHB', 'ITPL', 'IISC', 'BG',
]);

const BY_KEY = Object.fromEntries(BENGALURU_LOCALITIES.map((loc) => [loc.key, loc]));

function collapseInitials(str) {
  return str.replace(/\b(?:[a-z]\s+){1,3}[a-z]\b/g, (m) => m.replace(/\s+/g, ''));
}

export function normalizeAreaText(raw) {
  if (!raw) return '';
  let s = String(raw).toLowerCase();
  s = s.replace(/[.,_\/|()\-]+/g, ' ');
  s = s.replace(/\b56\d{4}\b/g, ' ');
  s = s.replace(/\b(bengaluru|bangalore|blr|karnataka|india)\b/g, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  s = collapseInitials(s);
  return s.replace(/\s+/g, ' ').trim();
}

function stripSubzoneTokens(norm) {
  let s = norm;
  s = s.replace(/\b\d+(?:st|nd|rd|th)?\s*(?:sector|sec|block|blk|stage|stg|phase|ph)\b/g, ' ');
  s = s.replace(/\b(?:sector|sec|block|blk|stage|stg|phase|ph)\s*\d+(?:st|nd|rd|th)?\b/g, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

function slugifyKey(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'other';
}

export function smartTitleCase(raw) {
  const cleaned = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  return cleaned
    .split(' ')
    .map((word) => {
      const bare = word.replace(/[^a-zA-Z0-9]/g, '');
      const upper = bare.toUpperCase();
      if (UPPERCASE_ACRONYMS.has(upper)) return word.replace(bare, upper);
      if (/^\d+(st|nd|rd|th)$/i.test(word)) return word.toLowerCase();
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

export function damerauLevenshtein(a, b) {
  const s = String(a || '');
  const t = String(b || '');
  const m = s.length;
  const n = t.length;
  if (m === 0) return n;
  if (n === 0) return m;
  if (s === t) return 0;

  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && s[i - 1] === t[j - 2] && s[i - 2] === t[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
      }
    }
  }
  return dp[m][n];
}

const EXACT_INDEX = new Map();
const FUZZY_CANDIDATES = [];

for (const loc of BENGALURU_LOCALITIES) {
  const forms = new Set([
    normalizeAreaText(loc.name),
    normalizeAreaText(loc.name.replace(/\b(layout|road)\b/gi, '')),
    ...loc.aliases.map(normalizeAreaText),
  ]);
  for (const form of forms) {
    if (!form) continue;
    if (!EXACT_INDEX.has(form)) EXACT_INDEX.set(form, loc);
    if (form.length >= 4) FUZZY_CANDIDATES.push({ form, loc });
  }
}

export function resolveCanonicalArea(rawArea = '', pincode = '') {
  const original = String(rawArea || '').trim().replace(/\s+/g, ' ');
  const pin = String(pincode || '').replace(/\D/g, '').slice(0, 6);

  if (!original) {
    if (pin && PINCODE_TO_KEY[pin]) {
      const loc = BY_KEY[PINCODE_TO_KEY[pin]];
      return {
        area: loc.name,
        canonicalKey: loc.key,
        primaryPincode: loc.primaryPincode,
        matched: true,
        method: 'pincode',
        changed: true,
        original,
      };
    }
    return { area: '', canonicalKey: 'other', primaryPincode: '', matched: false, method: 'empty', changed: false, original };
  }

  const norm = normalizeAreaText(original);
  const stripped = stripSubzoneTokens(norm);
  const strippedNoSuffix = stripped.replace(/\b(layout|lyt|road|rd)\b/g, ' ').replace(/\s+/g, ' ').trim();

  for (const candidate of [norm, stripped, strippedNoSuffix]) {
    if (candidate && EXACT_INDEX.has(candidate)) {
      const loc = EXACT_INDEX.get(candidate);
      const isExactName = original === loc.name;
      return {
        area: loc.name,
        canonicalKey: loc.key,
        primaryPincode: loc.primaryPincode,
        matched: true,
        method: isExactName ? 'exact' : 'alias',
        changed: !isExactName,
        original,
      };
    }
  }

  const fuzzyTarget = stripped || norm;
  if (fuzzyTarget.length >= 4) {
    let bestLoc = null;
    let bestDist = Infinity;
    let bestSim = 0;

    for (const item of FUZZY_CANDIDATES) {
      const maxLen = Math.max(fuzzyTarget.length, item.form.length);
      const maxAllowed = maxLen <= 6 ? 1 : maxLen <= 11 ? 2 : 3;
      if (Math.abs(fuzzyTarget.length - item.form.length) > maxAllowed) continue;

      const dist = damerauLevenshtein(fuzzyTarget, item.form);
      if (dist <= maxAllowed) {
        const sim = 1 - dist / maxLen;
        if (sim >= 0.72 && (dist < bestDist || (dist === bestDist && sim > bestSim))) {
          bestDist = dist;
          bestSim = sim;
          bestLoc = item.loc;
        }
      }
    }

    if (bestLoc) {
      return {
        area: bestLoc.name,
        canonicalKey: bestLoc.key,
        primaryPincode: bestLoc.primaryPincode,
        matched: true,
        method: 'fuzzy',
        changed: original !== bestLoc.name,
        original,
      };
    }
  }

  if (pin && PINCODE_TO_KEY[pin]) {
    const loc = BY_KEY[PINCODE_TO_KEY[pin]];
    return {
      area: loc.name,
      canonicalKey: loc.key,
      primaryPincode: loc.primaryPincode,
      matched: true,
      method: 'pincode',
      changed: original !== loc.name,
      original,
    };
  }

  const titled = smartTitleCase(original);
  return {
    area: titled,
    canonicalKey: slugifyKey(normalizeAreaText(titled) || titled),
    primaryPincode: '',
    matched: false,
    method: 'titlecase',
    changed: original !== titled,
    original,
  };
}

export function findAreaSuggestions(query = '', limit = 6) {
  const raw = String(query || '').trim();
  if (!raw) return BENGALURU_LOCALITIES.slice(0, limit);

  const qNorm = normalizeAreaText(raw);
  const qStrip = stripSubzoneTokens(qNorm);
  const scored = [];

  for (const loc of BENGALURU_LOCALITIES) {
    const nName = normalizeAreaText(loc.name);
    let score = 0;

    if (nName === qNorm || nName === qStrip) score = 100;
    else if (nName.startsWith(qStrip || qNorm)) score = 90;
    else if (loc.aliases.some((a) => normalizeAreaText(a).startsWith(qStrip || qNorm))) score = 84;
    else if (nName.includes(qStrip || qNorm)) score = 74;
    else if (loc.primaryPincode.startsWith(raw.replace(/\D/g, '')) && raw.replace(/\D/g, '').length >= 3) score = 70;
    else if ((qStrip || qNorm).length >= 4) {
      const target = qStrip || qNorm;
      const dist = damerauLevenshtein(target, nName);
      const maxLen = Math.max(target.length, nName.length);
      const sim = 1 - dist / maxLen;
      if (dist <= 3 && sim >= 0.55) {
        score = Math.round(sim * 68);
      } else {
        for (const a of loc.aliases) {
          const na = normalizeAreaText(a);
          const ad = damerauLevenshtein(target, na);
          const asim = 1 - ad / Math.max(target.length, na.length);
          if (ad <= 2 && asim >= 0.62) {
            score = Math.max(score, Math.round(asim * 65));
          }
        }
      }
    }

    if (score > 0) scored.push({ loc, score });
  }

  return scored
    .sort((a, b) => b.score - a.score || a.loc.name.localeCompare(b.loc.name))
    .slice(0, limit)
    .map((x) => x.loc);
}

export function normalizeClinicNameKey(name = '') {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildDuplicateClinicNames(clinics = []) {
  const counts = new Map();
  for (const c of clinics) {
    const key = normalizeClinicNameKey(c?.clinic_name);
    if (!key) continue;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return counts;
}

export function getClinicBranchHint(clinic = {}) {
  if (clinic.branch_label && String(clinic.branch_label).trim()) {
    return String(clinic.branch_label).trim();
  }
  const addr = String(clinic.address || '').trim();
  if (addr) {
    const firstPart = addr.split(',')[0].trim();
    if (firstPart.length > 0 && firstPart.length <= 26) return firstPart;
    return `${firstPart.slice(0, 22).trim()}…`;
  }
  return clinic.pincode || '';
}

export function formatClinicDisplayLabel(clinic = {}, dupCounts = null) {
  const name = clinic?.clinic_name || 'Clinic';
  const norm = normalizeClinicNameKey(name);
  const isDup = dupCounts ? (dupCounts.get(norm) || 0) > 1 : false;
  const branch = clinic?.branch_label ? String(clinic.branch_label).trim() : '';
  if (branch) return `${name} — ${branch}`;
  if (isDup) {
    const hint = getClinicBranchHint(clinic);
    const pin = clinic?.pincode ? ` (${clinic.pincode})` : '';
    return hint ? `${name} · ${hint}${pin}` : `${name}${pin}`;
  }
  return name;
}

export function matchesLocationSearch(query, { area, pincode, name, address, branchLabel, title } = {}) {
  const raw = String(query || '').trim();
  if (!raw) return true;
  const qLow = raw.toLowerCase();
  const qResolved = resolveCanonicalArea(raw, '');
  const itemResolved = resolveCanonicalArea(area, pincode);

  if (String(name || '').toLowerCase().includes(qLow)) return true;
  if (String(title || '').toLowerCase().includes(qLow)) return true;
  if (String(address || '').toLowerCase().includes(qLow)) return true;
  if (String(branchLabel || '').toLowerCase().includes(qLow)) return true;
  if (String(area || '').toLowerCase().includes(qLow)) return true;
  if (String(pincode || '').includes(qLow)) return true;

  if (qResolved.matched && qResolved.canonicalKey === itemResolved.canonicalKey) return true;
  if (itemResolved.area.toLowerCase().includes(qLow)) return true;

  return false;
}
