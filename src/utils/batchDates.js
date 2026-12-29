// Pure JS helpers for cohort batch scheduling & automatic past-date hiding.
// Handles structured batch_start_date (YYYY-MM-DD) AND legacy free-text schedule_dates (e.g. "Sat 26", "Jan 10–11").

const MONTHS = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

const WEEKDAYS = {
  sun: 0, sunday: 0,
  mon: 1, monday: 1,
  tue: 2, tues: 2, tuesday: 2,
  wed: 3, wednesday: 3,
  thu: 4, thur: 4, thurs: 4, thursday: 4,
  fri: 5, friday: 5,
  sat: 6, saturday: 6,
};

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function getLocalTodayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isValidIsoDate(str) {
  if (typeof str !== 'string') return false;
  const m = str.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo && dt.getUTCDate() === d;
}

function toUtcDate(isoStr) {
  const [y, m, d] = isoStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function fromUtcDate(dt) {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(isoDateStr, days = 0) {
  if (!isValidIsoDate(isoDateStr)) return '';
  const dt = toUtcDate(isoDateStr);
  dt.setUTCDate(dt.getUTCDate() + Number(days || 0));
  return fromUtcDate(dt);
}

export function computeBatchEndDate(startIso, durationDays = 1) {
  if (!isValidIsoDate(startIso)) return '';
  const span = Math.max(1, Number(durationDays) || 1);
  return addDaysIso(startIso, span - 1);
}

export function formatBatchSchedule(startIso, endIso = '', timings = '') {
  if (!isValidIsoDate(startIso)) return String(timings || '').trim();
  const startDt = toUtcDate(startIso);
  const sDay = SHORT_DAYS[startDt.getUTCDay()];
  const sDate = startDt.getUTCDate();
  const sMon = SHORT_MONTHS[startDt.getUTCMonth()];
  const sYear = startDt.getUTCFullYear();

  const validEnd = isValidIsoDate(endIso) && endIso >= startIso ? endIso : startIso;
  let label = `${sDay}, ${sDate} ${sMon} ${sYear}`;

  if (validEnd !== startIso) {
    const endDt = toUtcDate(validEnd);
    const eDay = SHORT_DAYS[endDt.getUTCDay()];
    const eDate = endDt.getUTCDate();
    const eMon = SHORT_MONTHS[endDt.getUTCMonth()];
    const eYear = endDt.getUTCFullYear();
    if (sYear === eYear && sMon === eMon) {
      label = `${sDay}–${eDay}, ${sDate}–${eDate} ${sMon} ${sYear}`;
    } else if (sYear === eYear) {
      label = `${sDay}–${eDay}, ${sDate} ${sMon}–${eDate} ${eMon} ${sYear}`;
    } else {
      label = `${sDay}–${eDay}, ${sDate} ${sMon} ${sYear}–${eDate} ${eMon} ${eYear}`;
    }
  }

  const cleanTimings = String(timings || '').trim();
  return cleanTimings ? `${label} · ${cleanTimings}` : label;
}

export function isCohortListing(item) {
  if (!item || !item.listing_type) return false;
  const t = String(item.listing_type);
  return !t.startsWith('job_') && t !== 'chair_rental';
}

function makeValidIso(y, moIdx, day) {
  if (moIdx < 0 || moIdx > 11 || day < 1 || day > 31) return null;
  const dt = new Date(Date.UTC(y, moIdx, day));
  if (dt.getUTCFullYear() === y && dt.getUTCMonth() === moIdx && dt.getUTCDate() === day) {
    return fromUtcDate(dt);
  }
  return null;
}

function inferClosestYear(moIdx, day, refIso) {
  const refDt = toUtcDate(refIso);
  const refYear = refDt.getUTCFullYear();
  let best = null;
  let bestDist = Infinity;
  for (const y of [refYear - 1, refYear, refYear + 1]) {
    const iso = makeValidIso(y, moIdx, day);
    if (!iso) continue;
    const dist = Math.abs(toUtcDate(iso).getTime() - refDt.getTime());
    if (dist < bestDist) {
      bestDist = dist;
      best = iso;
    }
  }
  return best;
}

export function parseBatchStartDate(item, referenceIso = getLocalTodayIso()) {
  if (!item) return null;

  // 1. Structured DB column
  if (item.batch_start_date && isValidIsoDate(String(item.batch_start_date).slice(0, 10))) {
    return String(item.batch_start_date).slice(0, 10);
  }

  const text = String(item.schedule_dates || '').trim();
  if (!text) return null;

  const refIso = isValidIsoDate(referenceIso) ? referenceIso : getLocalTodayIso();

  // 2. Explicit YYYY-MM-DD in schedule_dates
  const isoMatch = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch && isValidIsoDate(isoMatch[1])) {
    return isoMatch[1];
  }

  // 3a. "Jan 10", "Jan 10–11", "January 10, 2027"
  const mdyMatch = text.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:[–\-]\d{1,2})?(?:\s*,?\s*(20\d{2}))?\b/i
  );
  if (mdyMatch) {
    const moIdx = MONTHS[mdyMatch[1].toLowerCase()];
    const day = Number(mdyMatch[2]);
    if (mdyMatch[3]) {
      const explicit = makeValidIso(Number(mdyMatch[3]), moIdx, day);
      if (explicit) return explicit;
    }
    return inferClosestYear(moIdx, day, refIso);
  }

  // 3b. "10 Jan", "9–10 Jan 2027", "26 Dec"
  const dmyMatch = text.match(
    /\b(\d{1,2})(?:[–\-]\d{1,2})?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s*,?\s*(20\d{2}))?\b/i
  );
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const moIdx = MONTHS[dmyMatch[2].toLowerCase()];
    if (dmyMatch[3]) {
      const explicit = makeValidIso(Number(dmyMatch[3]), moIdx, day);
      if (explicit) return explicit;
    }
    return inferClosestYear(moIdx, day, refIso);
  }

  // 4. Legacy weekday + day-of-month only, e.g. "Sat 26" or "Sat–Sun, 26–27"
  const wdMatch = text.match(
    /\b(sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?)(?:\s*[–\-]\s*(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*)?[\s,·]+(\d{1,2})\b/i
  );
  if (wdMatch) {
    const targetWd = WEEKDAYS[wdMatch[1].toLowerCase()];
    const targetDay = Number(wdMatch[2]);
    if (targetDay >= 1 && targetDay <= 31) {
      // Anchor to created_at when available so legacy posts stay accurately dated even months later
      const createdIso = item.created_at ? String(item.created_at).slice(0, 10) : '';
      if (isValidIsoDate(createdIso)) {
        const startScan = toUtcDate(addDaysIso(createdIso, -1));
        for (let i = 0; i <= 95; i++) {
          const cand = new Date(startScan.getTime());
          cand.setUTCDate(cand.getUTCDate() + i);
          if (cand.getUTCDate() === targetDay && cand.getUTCDay() === targetWd) {
            return fromUtcDate(cand);
          }
        }
      }

      // Fallback: nearest matching (weekday, day) within +/- 2 months of referenceIso
      const refDt = toUtcDate(refIso);
      const refY = refDt.getUTCFullYear();
      const refM = refDt.getUTCMonth();
      let best = null;
      let bestDist = Infinity;
      for (let off = -2; off <= 2; off++) {
        const probe = new Date(Date.UTC(refY, refM + off, 1));
        const iso = makeValidIso(probe.getUTCFullYear(), probe.getUTCMonth(), targetDay);
        if (!iso) continue;
        const dt = toUtcDate(iso);
        if (dt.getUTCDay() !== targetWd) continue;
        const dist = Math.abs(dt.getTime() - refDt.getTime());
        if (dist < bestDist) {
          bestDist = dist;
          best = iso;
        }
      }
      if (best) return best;
    }
  }

  return null;
}

export function isBatchExpired(item, todayIso = getLocalTodayIso()) {
  if (!item || item.isDemo) return false;
  if (!isCohortListing(item)) return false;
  if (item.auto_hide_expired === false) return false;
  const startIso = parseBatchStartDate(item, todayIso);
  if (!startIso) return false;
  return startIso < todayIso;
}

export function getBatchDateStub(item, todayIso = getLocalTodayIso()) {
  const startIso = parseBatchStartDate(item, todayIso);
  if (startIso) {
    const dt = toUtcDate(startIso);
    return {
      top: SHORT_DAYS[dt.getUTCDay()].toUpperCase(),
      bottom: String(dt.getUTCDate()),
    };
  }
  const scheduleStr = String(item?.schedule_dates || '');
  const fallbackDays = item?.duration_days || 2;
  if (!scheduleStr) return { top: `${fallbackDays}D`, bottom: 'OPEN' };
  const m = scheduleStr.match(/(Mon|Tue|Wed|Thu|Fri|Sat|Sun)[^·,]*?(\d{1,2})/i);
  if (m) return { top: m[1].toUpperCase(), bottom: m[2] };
  const d = scheduleStr.match(/\b(\d{1,2})\b/);
  if (d) return { top: `${fallbackDays}D`, bottom: d[1] };
  return { top: `${fallbackDays}D`, bottom: 'BATCH' };
}
