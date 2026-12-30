import test from 'node:test';
import assert from 'node:assert/strict';

import {
  csvCell,
  hashPassword,
  isValidIndianMobile,
  needsHashUpgrade,
  normalizePhone,
  safeHttpUrl,
  safeImageSrc,
  verifyPassword,
} from '../src/config.js';
import { CLINICAL_QUIZ_BANK } from '../src/data/contentData.js';
import {
  CircuitBreaker,
  TTLCache,
  checkRateLimit,
  createIdempotencyKey,
  resetRateLimit,
} from '../src/utils/appUtils.js';
import { getLatencyStats, maskPii, percentile, recordApiMetric, resetTelemetry } from '../src/utils/logger.js';

test('Indian mobile validation & normalization', () => {
  assert.equal(normalizePhone('+91 98765 43210'), '9876543210');
  assert.equal(isValidIndianMobile('9876543210'), true);
  assert.equal(isValidIndianMobile('1234567890'), false);
  assert.equal(isValidIndianMobile('98765'), false);
});

test('URL & WebP image sanitization blocks unsafe schemes', () => {
  assert.equal(safeHttpUrl('javascript:alert(1)'), null);
  assert.equal(safeHttpUrl('data:text/html,hi'), null);
  assert.equal(safeHttpUrl('https://example.com/a.webp'), 'https://example.com/a.webp');
  assert.equal(safeImageSrc('data:image/webp;base64,AAAA'), 'data:image/webp;base64,AAAA');
  assert.equal(safeImageSrc('data:image/svg+xml;base64,AAAA'), null);
});

test('CSV cell escapes Excel formula injection', () => {
  assert.equal(csvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)".replace(/^/, '"') + '"');
  assert.equal(csvCell('+919876543210'), "'+919876543210".replace(/^/, '"') + '"');
  assert.equal(csvCell('Hello "Doc"'), '"Hello ' + '""Doc""' + '"');
});

test('PBKDF2 password hashing, verify & legacy upgrade detection', async () => {
  const hash = await hashPassword('StrongPass123');
  assert.ok(hash.startsWith('pbkdf2$'));
  assert.equal(needsHashUpgrade(hash), false);
  assert.equal(await verifyPassword('StrongPass123', hash), true);
  assert.equal(await verifyPassword('WrongPass', hash), false);
  assert.equal(needsHashUpgrade('deadbeef:abcdef'), true);
});

test('TTL cache hit, expiry and invalidation', () => {
  const cache = new TTLCache(1000, 2);
  cache.set('a', 1, 1000, 100);
  assert.equal(cache.get('a', 500), 1);
  assert.equal(cache.get('a', 1500), null);
  cache.set('b', 2, 1000, 100);
  cache.set('c', 3, 1000, 100);
  cache.set('d', 4, 1000, 100);
  assert.equal(cache.size(), 2);
  cache.invalidate();
  assert.equal(cache.size(), 0);
});

test('Circuit breaker trips OPEN after threshold and recovers', () => {
  const cb = new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 5000 });
  assert.equal(cb.canAttempt(0), true);
  cb.recordFailure(100);
  assert.equal(cb.state, 'CLOSED');
  cb.recordFailure(200);
  assert.equal(cb.state, 'OPEN');
  assert.equal(cb.canAttempt(1000), false);
  assert.equal(cb.canAttempt(6000), true);
  assert.equal(cb.state, 'HALF_OPEN');
  cb.recordSuccess();
  assert.equal(cb.state, 'CLOSED');
});

test('Rate limiter blocks rapid bursts inside window', () => {
  resetRateLimit('test_rl');
  assert.equal(checkRateLimit('test_rl', 2, 10000, 100).allowed, true);
  assert.equal(checkRateLimit('test_rl', 2, 10000, 200).allowed, true);
  assert.equal(checkRateLimit('test_rl', 2, 10000, 300).allowed, false);
  assert.equal(checkRateLimit('test_rl', 2, 10000, 12000).allowed, true);
});

test('Idempotency keys are unique', () => {
  const a = createIdempotencyKey();
  const b = createIdempotencyKey();
  assert.ok(a.length >= 12);
  assert.notEqual(a, b);
});

test('P95 latency & PII masking', () => {
  resetTelemetry();
  for (const ms of [100, 200, 300, 400, 1000]) {
    recordApiMetric({ durationMs: ms, ok: true, status: 200, path: '/test' });
  }
  const st = getLatencyStats();
  assert.equal(st.p50Ms, 300);
  assert.equal(st.p95Ms, 1000);
  assert.equal(percentile([10, 20, 30], 95), 30);
  assert.equal(maskPii('9876543210'), '***3210');
  assert.equal(maskPii('doctor@example.com'), 'do***@example.com');
});

test('Quiz bank integrity (30 Qs, 10 Easy/Medium/Hard, balanced answers)', () => {
  assert.equal(CLINICAL_QUIZ_BANK.length, 30);
  const diffCounts = { easy: 0, medium: 0, hard: 0 };
  const ansCounts = [0, 0, 0, 0];
  for (const q of CLINICAL_QUIZ_BANK) {
    assert.ok(q.options.length === 4);
    assert.ok(q.ans >= 0 && q.ans <= 3);
    assert.ok(q.exp.length > 10);
    diffCounts[q.difficulty] += 1;
    ansCounts[q.ans] += 1;
  }
  assert.deepEqual(diffCounts, { easy: 10, medium: 10, hard: 10 });
  for (const c of ansCounts) assert.ok(c >= 5 && c <= 10);
});

import { addDaysToIso, buildFollowUpMessage, calculateLaMaxDose } from '../src/utils/laDoseCalc.js';

test('LA Dose Calculator — 2% Lignocaine plain 70 kg adult', () => {
  const r = calculateLaMaxDose({ drugId: 'lido_plain', weightKg: 70, cartridgeMl: 1.8, cardiacLimit: false });
  assert.equal(r.mgPerCartridge, 36);
  assert.equal(r.maxDrugMg, 300); // capped at 300 mg (4.4*70 = 308)
  assert.equal(r.safeWholeCartridges, 8);
});

test('LA Dose Calculator — 2% Lignocaine 1:80,000 cardiac cap (0.04 mg Epi)', () => {
  const r = calculateLaMaxDose({ drugId: 'lido_80k', weightKg: 70, cartridgeMl: 1.8, cardiacLimit: true });
  assert.equal(r.epiUgPerCartridge, 22.5);
  assert.equal(r.epiMaxUg, 40);
  assert.equal(r.safeWholeCartridges, 1); // 40 / 22.5 = 1.77 -> 1 whole cartridge
  assert.ok(r.limitingFactor.includes('Cardiac'));
});

test('LA Dose Calculator — pediatric 20 kg Lignocaine 1:100,000', () => {
  const r = calculateLaMaxDose({ drugId: 'lido_100k', weightKg: 20, cartridgeMl: 1.8, cardiacLimit: false });
  assert.equal(r.maxDrugMg, 140); // 7*20
  assert.equal(r.safeWholeCartridges, 3); // 140/36 = 3.88
});

test('LA Dose Calculator — 4% Articaine 1.7 mL healthy 70 kg adult', () => {
  const r = calculateLaMaxDose({ drugId: 'articaine_100k', weightKg: 70, cartridgeMl: 1.7, cardiacLimit: false });
  assert.equal(r.mgPerCartridge, 68);
  assert.equal(r.maxDrugMg, 490);
  assert.equal(r.safeWholeCartridges, 7); // 490/68 = 7.20
});

test('Follow-up date helper & multilingual messages', () => {
  assert.equal(addDaysToIso('2026-12-26', 7), '2027-01-02');
  assert.equal(addDaysToIso('2026-12-26', 180), '2027-06-24');
  assert.ok(buildFollowUpMessage({ name: 'Asha', visitType: 'ext_d1', clinicName: 'HSR Smile', lang: 'kn' }).includes('ನಮಸ್ಕಾರ'));
  assert.ok(buildFollowUpMessage({ name: 'Ravi', visitType: 'scaling_6m', clinicName: 'HSR Smile', lang: 'hi' }).includes('नमस्ते'));
});

import { computeBatchEndDate, formatBatchSchedule, getBatchDateStub, isBatchExpired, parseBatchStartDate } from '../src/utils/batchDates.js';

test('Batch date expiry — legacy "Sat 26" created Dec 25, 2026 hides on Sun Dec 27, 2026', () => {
  const item = { listing_type: 'cohort_2day', schedule_dates: 'Sat 26', created_at: '2026-12-25T09:00:00Z' };
  assert.equal(parseBatchStartDate(item, '2026-12-27'), '2026-12-26');
  assert.equal(isBatchExpired(item, '2026-12-25'), false);
  assert.equal(isBatchExpired(item, '2026-12-26'), false);
  assert.equal(isBatchExpired(item, '2026-12-27'), true);
  assert.equal(isBatchExpired(item, '2027-02-15'), true);
  assert.deepEqual(getBatchDateStub(item, '2026-12-27'), { top: 'SAT', bottom: '26' });
});

test('Batch date expiry — structured batch_start_date, auto_hide_expired & rollover', () => {
  const past = { listing_type: 'cohort_2day', batch_start_date: '2026-12-26', batch_end_date: '2026-12-27', auto_hide_expired: true };
  assert.equal(isBatchExpired(past, '2026-12-27'), true);
  assert.equal(isBatchExpired({ ...past, auto_hide_expired: false }, '2026-12-27'), false);

  const upcoming = { listing_type: 'cohort_2day', schedule_dates: 'Sat–Sun, Jan 10–11', created_at: '2026-12-27T08:00:00Z' };
  assert.equal(parseBatchStartDate(upcoming, '2026-12-27'), '2027-01-10');
  assert.equal(isBatchExpired(upcoming, '2026-12-27'), false);

  const job = { listing_type: 'job_associate', schedule_dates: 'Sat 26' };
  assert.equal(isBatchExpired(job, '2026-12-27'), false);

  const demo = { isDemo: true, listing_type: 'cohort_2day', batch_start_date: '2020-01-01' };
  assert.equal(isBatchExpired(demo, '2026-12-27'), false);

  assert.equal(computeBatchEndDate('2027-01-09', 2), '2027-01-10');
  assert.equal(formatBatchSchedule('2027-01-09', '2027-01-10', '10 AM – 2 PM'), 'Sat–Sun, 9–10 Jan 2027 · 10 AM – 2 PM');
});

import {
  buildDuplicateClinicNames,
  findAreaSuggestions,
  formatClinicDisplayLabel,
  matchesLocationSearch,
  resolveCanonicalArea,
} from '../src/utils/locations.js';

test('Canonical area normalization collapses casing, initials, sectors & typos', () => {
  assert.equal(resolveCanonicalArea('Hsr Layout').area, 'HSR Layout');
  assert.equal(resolveCanonicalArea('Hsr Layout').canonicalKey, 'hsr_layout');
  assert.equal(resolveCanonicalArea('HSR Layout').canonicalKey, 'hsr_layout');
  assert.equal(resolveCanonicalArea('hsr').area, 'HSR Layout');
  assert.equal(resolveCanonicalArea('H.S.R. Sector 2').area, 'HSR Layout');
  assert.equal(resolveCanonicalArea('HSR Layuot').area, 'HSR Layout');
  assert.equal(resolveCanonicalArea('Kormangla').area, 'Koramangala');
  assert.equal(resolveCanonicalArea('Indranagar').area, 'Indiranagar');
  assert.equal(resolveCanonicalArea('Belandur').area, 'Bellandur');
  assert.equal(resolveCanonicalArea('btm 2nd stage').area, 'BTM Layout');
  assert.equal(resolveCanonicalArea('', '560102').area, 'HSR Layout');
  assert.equal(resolveCanonicalArea('mysuru road').area, 'Mysuru Road');
  assert.equal(resolveCanonicalArea('Mysuru  Road').canonicalKey, resolveCanonicalArea('mysuru road').canonicalKey);
});

test('Location search matches typos & canonical zones', () => {
  assert.equal(matchesLocationSearch('hsr', { area: 'Hsr Layout', pincode: '560102', name: 'CD dental' }), true);
  assert.equal(matchesLocationSearch('kormangala', { area: 'Koramangala', pincode: '560034', name: 'Smile Care' }), true);
  assert.equal(matchesLocationSearch('whitefield', { area: 'HSR Layout', pincode: '560102', name: 'CD dental' }), false);
  assert.equal(findAreaSuggestions('hsr')[0].name, 'HSR Layout');
});

test('Same-named clinics remain strictly separate with branch disambiguation', () => {
  const clinics = [
    { id: 'c1', clinic_name: 'CD Dental', area: 'HSR Layout', pincode: '560102', address: '#501 Sector 1', branch_label: 'Sector 1' },
    { id: 'c2', clinic_name: 'CD dental', area: 'Hsr Layout', pincode: '560102', address: '#12 27th Main', branch_label: '' },
  ];
  const dups = buildDuplicateClinicNames(clinics);
  assert.equal(dups.get('cd dental'), 2);
  assert.notEqual(formatClinicDisplayLabel(clinics[0], dups), formatClinicDisplayLabel(clinics[1], dups));
});

import { isCohortListing } from '../src/utils/batchDates.js';
import { BANNER_MEDIA_URLS, getBannerSrc, hasBannerPhoto, normalizeIdentity, timingSafeEqualStr } from '../src/config.js';
import { DEFAULT_RENTAL_TERMS, EXAMPLE_CHAIR_RENTALS, formatRentalRate } from '../src/data/chairRentalData.js';

test('Chair rental listings are never mistaken for expired cohort batches', () => {
  const rental = { listing_type: 'chair_rental', schedule_dates: 'Sat 26', created_at: '2026-12-01T00:00:00Z' };
  assert.equal(isCohortListing(rental), false);
  assert.equal(isBatchExpired(rental, '2027-02-01'), false);
  assert.equal(formatRentalRate({ rate: 900, billing_unit: 'hour' }), '₹900/hr');
  assert.equal(formatRentalRate({ rate: 2200, billing_unit: 'half_day' }), '₹2,200/half-day');
  assert.ok(DEFAULT_RENTAL_TERMS.includes('informed consent'));
  assert.ok(EXAMPLE_CHAIR_RENTALS.every((r) => r.isDemo === true));
  assert.equal(getBannerSrc('chair-rental'), '/banners/photos/chair-rental.webp');
});

test('Banner media helpers map populated WebP photos and leave empty slots clean', () => {
  assert.equal(typeof BANNER_MEDIA_URLS['chair-rental'], 'string');
  assert.equal(getBannerSrc('hero-hub'), '/banners/photos/hero-hub.webp');
  assert.equal(getBannerSrc('cohorts'), '/banners/photos/cohorts.webp');
  assert.equal(getBannerSrc('tools'), '/banners/photos/tools.webp');
  assert.equal(getBannerSrc('learn'), '/banners/photos/learn.webp');
  assert.equal(hasBannerPhoto('hero-hub'), true);
  assert.equal(getBannerSrc('market'), '');
  assert.equal(hasBannerPhoto('market'), false);
});

test('Security hardening: timingSafeEqualStr and normalizeIdentity', () => {
  assert.equal(timingSafeEqualStr('abc123', 'abc123'), true);
  assert.equal(timingSafeEqualStr('abc123', 'abc124'), false);
  assert.equal(timingSafeEqualStr('abc', 'abcd'), false);
  assert.equal(normalizeIdentity('  Doctor@Example.COM '), 'doctor@example.com');
  assert.equal(normalizeIdentity('Cafe\u0301', { lowercase: false }), 'Café');
});
