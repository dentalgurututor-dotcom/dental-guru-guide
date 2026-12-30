// Pure JS production helpers: TTL Cache, Circuit Breaker, Rate Limiter, Idempotency & Fetch Timeout.
import { buildTraceparent, recordApiMetric } from './logger.js';

export class TTLCache {
  constructor(defaultTtlMs = 30000, maxEntries = 50) {
    this.defaultTtlMs = defaultTtlMs;
    this.maxEntries = maxEntries;
    this.store = new Map();
  }

  get(key, now = Date.now()) {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (now > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  set(key, value, ttlMs = this.defaultTtlMs, now = Date.now()) {
    if (this.store.size >= this.maxEntries && !this.store.has(key)) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) this.store.delete(oldestKey);
    }
    this.store.set(key, { value, expiresAt: now + ttlMs });
  }

  invalidate(key) {
    if (key) this.store.delete(key);
    else this.store.clear();
  }

  size() {
    return this.store.size;
  }
}

export class CircuitBreaker {
  constructor({ failureThreshold = 3, resetTimeoutMs = 20000 } = {}) {
    this.failureThreshold = failureThreshold;
    this.resetTimeoutMs = resetTimeoutMs;
    this.failures = 0;
    this.state = 'CLOSED'; // CLOSED | OPEN | HALF_OPEN
    this.openedAt = 0;
  }

  canAttempt(now = Date.now()) {
    if (this.state === 'CLOSED') return true;
    if (this.state === 'OPEN' && now - this.openedAt >= this.resetTimeoutMs) {
      this.state = 'HALF_OPEN';
      return true;
    }
    return this.state === 'HALF_OPEN';
  }

  recordSuccess() {
    this.failures = 0;
    this.state = 'CLOSED';
    this.openedAt = 0;
  }

  recordFailure(now = Date.now()) {
    this.failures += 1;
    if (this.failures >= this.failureThreshold || this.state === 'HALF_OPEN') {
      this.state = 'OPEN';
      this.openedAt = now;
    }
  }

  reset() {
    this.failures = 0;
    this.state = 'CLOSED';
    this.openedAt = 0;
  }

  getStatus(now = Date.now()) {
    const remainingMs =
      this.state === 'OPEN' ? Math.max(0, this.resetTimeoutMs - (now - this.openedAt)) : 0;
    return { state: this.state, failures: this.failures, retryInSec: Math.ceil(remainingMs / 1000) };
  }
}

const memoryBuckets = new Map();

function readBucket(key) {
  try {
    if (typeof globalThis.sessionStorage !== 'undefined') {
      const raw = globalThis.sessionStorage.getItem(`dgg_rl_${key}`);
      if (raw) return JSON.parse(raw);
    }
  } catch {}
  return memoryBuckets.get(key) || [];
}

function writeBucket(key, timestamps) {
  memoryBuckets.set(key, timestamps);
  try {
    if (typeof globalThis.sessionStorage !== 'undefined') {
      globalThis.sessionStorage.setItem(`dgg_rl_${key}`, JSON.stringify(timestamps));
    }
  } catch {}
}

export function checkRateLimit(bucket, maxAttempts = 5, windowMs = 60000, now = Date.now()) {
  const recent = readBucket(bucket).filter((t) => now - t < windowMs);
  if (recent.length >= maxAttempts) {
    const oldest = recent[0];
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
    return { allowed: false, retryAfterSec };
  }
  recent.push(now);
  writeBucket(bucket, recent);
  return { allowed: true, retryAfterSec: 0 };
}

export function resetRateLimit(bucket) {
  if (bucket) {
    memoryBuckets.delete(bucket);
    try {
      if (typeof globalThis.sessionStorage !== 'undefined') {
        globalThis.sessionStorage.removeItem(`dgg_rl_${bucket}`);
      }
    } catch {}
  } else {
    memoryBuckets.clear();
  }
}

export function createIdempotencyKey() {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    const b = new Uint8Array(8);
    globalThis.crypto.getRandomValues(b);
    return `idem_${Date.now()}_${Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')}`;
  }
  throw new Error('Secure random generator unavailable');
}

export async function fetchWithTimeout(input, init = {}, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const start = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
  const { traceId, traceparent } = buildTraceparent();
  const rawUrl = typeof input === 'string' ? input : input?.url || '';
  let shortPath = rawUrl;
  try {
    shortPath = new URL(rawUrl).pathname;
  } catch {}

  const headers = new Headers(init?.headers || {});
  if (!headers.has('x-trace-id')) headers.set('x-trace-id', traceId);
  if (!headers.has('traceparent')) headers.set('traceparent', traceparent);

  if (init?.signal) {
    if (init.signal.aborted) controller.abort();
    else init.signal.addEventListener('abort', () => controller.abort(), { once: true });
  }

  try {
    const res = await fetch(input, { ...init, headers, signal: controller.signal });
    const elapsed = (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) - start;
    recordApiMetric({ durationMs: elapsed, ok: res.ok, status: res.status, path: shortPath, traceId });
    return res;
  } catch (err) {
    const elapsed = (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) - start;
    const timedOut = err?.name === 'AbortError';
    recordApiMetric({ durationMs: elapsed, ok: false, timedOut, status: 0, path: shortPath, traceId });
    if (timedOut) {
      const timeoutErr = new Error(`Request timed out after ${Math.round(timeoutMs / 1000)}s`);
      timeoutErr.name = 'TimeoutError';
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export function isMissingColumnError(err, colName) {
  if (!err) return false;
  const msg = String(err.message || '').toLowerCase();
  return msg.includes(String(colName).toLowerCase()) && (msg.includes('column') || msg.includes('schema cache'));
}
