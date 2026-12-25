-- =========================================================================
-- Dental Guru Guide V2.2 — REVENUE / MONETIZATION MIGRATION
-- Run in Supabase Dashboard -> SQL Editor -> New Query -> Run
-- Safe on your existing database (adds 1 table only; keeps all existing data).
-- =========================================================================

CREATE TABLE IF NOT EXISTS public.monetization_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_type TEXT NOT NULL CHECK (request_type IN ('lab_quote', 'survival_pack', 'assisted_hiring')),
  profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  clinic_name TEXT,
  phone TEXT NOT NULL,
  area TEXT,
  plan_code TEXT,
  amount INT DEFAULT 0,
  details JSONB DEFAULT '{}'::JSONB,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'paid', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_monetization_type_status ON public.monetization_requests(request_type, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_monetization_phone ON public.monetization_requests(phone);

-- Explicit Data API GRANTs (Required by Supabase since May 30 / Oct 30, 2026)
-- Without these, supabase-js queries fail with Postgres error 42501.
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.monetization_requests
TO anon, authenticated, service_role;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;

-- Phase 1 pilot mode: RLS off for quick MVP validation without OTP.
-- Before scaling past your trusted initial pilot (and ahead of India DPDP Rules enforcement in May 2027),
-- switch logins to Supabase Auth, enable RLS on all tables, and restrict anon write/read grants.
ALTER TABLE public.monetization_requests DISABLE ROW LEVEL SECURITY;
