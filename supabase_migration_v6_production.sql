-- =========================================================================
-- Dental Guru Guide V3.2 — PRODUCTION HARDENING (SAFE ADDITIVE MIGRATION)
-- Run in Supabase Dashboard -> SQL Editor -> New Query -> Run
-- Adds idempotency_key (prevents duplicate orders/bookings) + audit_logs + indexes.
-- Safe on existing pilot data — does NOT lock out your current users.
-- =========================================================================

ALTER TABLE public.bookings_applications ADD COLUMN IF NOT EXISTS idempotency_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_idempotency_unique
  ON public.bookings_applications (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

ALTER TABLE public.monetization_requests ADD COLUMN IF NOT EXISTS idempotency_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_monetization_idempotency_unique
  ON public.monetization_requests (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_table TEXT NOT NULL,
  target_id TEXT,
  trace_id TEXT,
  details JSONB DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_listings_created_desc ON public.listings(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_clinics_created_desc ON public.clinics(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_profiles_role_verified ON public.profiles(role, is_verified);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_desc ON public.audit_logs(created_at DESC);

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.audit_logs TO anon, authenticated, service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;

ALTER TABLE public.audit_logs DISABLE ROW LEVEL SECURITY;
