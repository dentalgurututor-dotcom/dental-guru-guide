// Structured JSON logger, Trace-ID helper & rolling P50/P95 latency tracker.
// Pure JS (no React/Vite dependency) so Node tests can import it directly.

const MAX_LATENCY_SAMPLES = 200;
const MAX_LOG_ENTRIES = 60;

const latencySamples = [];
const recentLogs = [];
let totalRequests = 0;
let totalErrors = 0;
let totalTimeouts = 0;

function randomHex(bytes) {
  const arr = new Uint8Array(bytes);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < bytes; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function createTraceId() {
  return randomHex(16);
}

export function buildTraceparent(traceId = createTraceId()) {
  const spanId = randomHex(8);
  return { traceId, traceparent: `00-${traceId}-${spanId}-01` };
}

export function maskPii(value) {
  if (value === null || value === undefined) return value;
  const s = String(value);
  if (s.includes('@')) {
    const [u, d] = s.split('@');
    return `${(u || '').slice(0, 2)}***@${d || ''}`;
  }
  if (/^\+?\d{10,13}$/.test(s.replace(/\s+/g, ''))) {
    return `***${s.slice(-4)}`;
  }
  return s;
}

function sanitizeMeta(meta) {
  if (!meta || typeof meta !== 'object') return undefined;
  const out = {};
  for (const [k, v] of Object.entries(meta)) {
    const low = k.toLowerCase();
    if (low.includes('password') || low.includes('token') || low.includes('secret') || low.includes('pin')) {
      out[k] = '[REDACTED]';
    } else if (low.includes('phone') || low.includes('email')) {
      out[k] = maskPii(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export function logEvent(level, event, meta = {}) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    event,
    traceId: meta.traceId || null,
    durationMs: typeof meta.durationMs === 'number' ? Math.round(meta.durationMs) : undefined,
    meta: sanitizeMeta(meta),
  };

  recentLogs.unshift(entry);
  if (recentLogs.length > MAX_LOG_ENTRIES) recentLogs.length = MAX_LOG_ENTRIES;

  const isProd =
    typeof globalThis.location !== 'undefined' &&
    !String(globalThis.location.hostname || '').includes('localhost');

  if (!isProd || level === 'error' || level === 'warn') {
    const line = JSON.stringify(entry);
    if (level === 'error') console.error(line);
    else if (level === 'warn') console.warn(line);
    else console.info(line);
  }
  return entry;
}

export function recordApiMetric({ durationMs, ok, timedOut = false, status = 0, path = '', traceId = '' }) {
  totalRequests += 1;
  if (!ok) totalErrors += 1;
  if (timedOut) totalTimeouts += 1;
  if (typeof durationMs === 'number' && Number.isFinite(durationMs) && durationMs >= 0) {
    latencySamples.push(durationMs);
    if (latencySamples.length > MAX_LATENCY_SAMPLES) latencySamples.shift();
  }
  if (!ok || timedOut || durationMs > 2500) {
    logEvent(timedOut || !ok ? 'error' : 'warn', timedOut ? 'api.timeout' : !ok ? 'api.error' : 'api.slow', {
      traceId,
      path,
      status,
      durationMs,
    });
  }
}

export function percentile(sortedValues, p) {
  if (!sortedValues.length) return 0;
  const idx = Math.min(sortedValues.length - 1, Math.max(0, Math.ceil((p / 100) * sortedValues.length) - 1));
  return Math.round(sortedValues[idx]);
}

export function getLatencyStats() {
  const sorted = [...latencySamples].sort((a, b) => a - b);
  return {
    sampleCount: sorted.length,
    totalRequests,
    totalErrors,
    totalTimeouts,
    errorRatePct: totalRequests ? Math.round((totalErrors / totalRequests) * 1000) / 10 : 0,
    p50Ms: percentile(sorted, 50),
    p95Ms: percentile(sorted, 95),
    maxMs: sorted.length ? Math.round(sorted[sorted.length - 1]) : 0,
  };
}

export function getRecentLogs() {
  return [...recentLogs];
}

export function resetTelemetry() {
  latencySamples.length = 0;
  recentLogs.length = 0;
  totalRequests = 0;
  totalErrors = 0;
  totalTimeouts = 0;
}
