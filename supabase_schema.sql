-- =========================================================================
-- Dental Guru Guide V2 — FULL FRESH SCHEMA (All 8 Tables + 2026 GRANTs)
-- Safe on a brand-new project OR an existing V1 project.
-- =========================================================================

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role TEXT NOT NULL CHECK (role IN ('clinic', 'student_intern', 'bds', 'mds', 'assistant', 'admin')),
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  area TEXT NOT NULL,
  pincode TEXT NOT NULL,
  specialty TEXT,
  reg_number TEXT,
  id_doc_url TEXT,
  is_verified BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.clinics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  clinic_name TEXT NOT NULL,
  address TEXT NOT NULL,
  area TEXT NOT NULL,
  pincode TEXT NOT NULL,
  google_maps_url TEXT,
  num_chairs INT DEFAULT 1,
  accepts_observers BOOLEAN DEFAULT FALSE,
  accepts_mentees BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.clinics ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.clinics ADD COLUMN IF NOT EXISTS equipment_tags TEXT[] DEFAULT '{}'::TEXT[];
ALTER TABLE public.clinics ADD COLUMN IF NOT EXISTS is_verified BOOLEAN DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS public.listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID REFERENCES public.clinics(id) ON DELETE CASCADE,
  listing_type TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  eligible_roles TEXT[] NOT NULL,
  student_fee INT DEFAULT 0,
  clinic_payout INT DEFAULT 0,
  duration_days INT,
  status TEXT DEFAULT 'open' CHECK (status IN ('open', 'filled', 'closed')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS max_seats INT DEFAULT 4;
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS schedule_dates TEXT;
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS case_tags TEXT[] DEFAULT '{}'::TEXT[];
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS salary_info TEXT;

CREATE TABLE IF NOT EXISTS public.bookings_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID REFERENCES public.listings(id) ON DELETE CASCADE,
  candidate_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'paid', 'completed', 'cancelled')),
  payment_ref TEXT,
  start_date DATE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.bookings_applications ADD COLUMN IF NOT EXISTS note TEXT;

CREATE INDEX IF NOT EXISTS idx_clinics_pincode ON public.clinics(pincode);
CREATE INDEX IF NOT EXISTS idx_clinics_area ON public.clinics(area);
CREATE INDEX IF NOT EXISTS idx_listings_type_status ON public.listings(listing_type, status);
CREATE INDEX IF NOT EXISTS idx_bookings_listing_status ON public.bookings_applications(listing_id, status);

CREATE OR REPLACE FUNCTION public.get_listing_seat_counts()
RETURNS TABLE(listing_id UUID, taken_count BIGINT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT b.listing_id, COUNT(*)::BIGINT AS taken_count
  FROM public.bookings_applications b
  WHERE b.status IN ('approved', 'paid', 'completed')
  GROUP BY b.listing_id;
$$;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.profiles,
  public.clinics,
  public.listings,
  public.bookings_applications
TO anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.get_listing_seat_counts() TO anon, authenticated, service_role;

ALTER TABLE public.profiles DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinics DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.listings DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings_applications DISABLE ROW LEVEL SECURITY;

-- =========================================================================
-- Dental Guru Guide V2 — SAFE ADDITIVE MIGRATION
-- Run this in Supabase Dashboard -> SQL Editor -> New Query -> Run
-- Safe on your EXISTING jsaripktssizhprzemlz project (keeps all V1 data!).
-- =========================================================================

-- 1. Widen profiles role constraint to include Dental Assistants + consultant fields
DO $$
DECLARE
  con_name TEXT;
BEGIN
  FOR con_name IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND t.relname = 'profiles'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) LIKE '%role%'
  LOOP
    EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT %I', con_name);
  END LOOP;
END $$;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('clinic', 'student_intern', 'bds', 'mds', 'assistant', 'admin'));

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS bio TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS experience_years INT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS availability_days TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS fee_note TEXT;

-- 2. Widen listings type constraint to allow Dental Assistant openings
DO $$
DECLARE
  con_name TEXT;
BEGIN
  FOR con_name IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND t.relname = 'listings'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) LIKE '%listing_type%'
  LOOP
    EXECUTE format('ALTER TABLE public.listings DROP CONSTRAINT %I', con_name);
  END LOOP;
END $$;

ALTER TABLE public.listings
  ADD CONSTRAINT listings_listing_type_check
  CHECK (listing_type IN (
    'cohort_2day',
    'cohort_7day',
    'observership',
    'mentorship',
    'specialty_shadowing',
    'job_associate',
    'job_visiting_mds',
    'job_assistant'
  ));

-- 3. Clinic Daily Ops Checklist Logs
CREATE TABLE IF NOT EXISTS public.clinic_checklists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_key TEXT NOT NULL,
  profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  check_date DATE NOT NULL,
  item_key TEXT NOT NULL,
  label TEXT NOT NULL,
  category TEXT NOT NULL,
  is_done BOOLEAN DEFAULT FALSE,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (owner_key, check_date, item_key)
);

-- 4. Ask a Mentor Q&A
CREATE TABLE IF NOT EXISTS public.mentor_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  author_label TEXT NOT NULL,
  is_anonymous BOOLEAN DEFAULT TRUE,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT DEFAULT 'open' CHECK (status IN ('open', 'answered', 'hidden')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mentor_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID REFERENCES public.mentor_questions(id) ON DELETE CASCADE,
  author_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  author_label TEXT NOT NULL,
  author_role TEXT DEFAULT 'bds',
  body TEXT NOT NULL,
  is_verified_mentor BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Used Equipment & Clinic Space Marketplace
CREATE TABLE IF NOT EXISTS public.marketplace_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  seller_name TEXT NOT NULL,
  seller_phone TEXT NOT NULL,
  item_type TEXT NOT NULL CHECK (item_type IN ('sell', 'buy', 'rent')),
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  price INT DEFAULT 0,
  condition TEXT DEFAULT 'Good',
  area TEXT NOT NULL,
  city TEXT DEFAULT 'Bengaluru',
  image_url TEXT,
  status TEXT DEFAULT 'open' CHECK (status IN ('open', 'sold', 'closed')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_checklists_owner_date ON public.clinic_checklists(owner_key, check_date);
CREATE INDEX IF NOT EXISTS idx_mentor_q_status ON public.mentor_questions(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mentor_a_qid ON public.mentor_answers(question_id);
CREATE INDEX IF NOT EXISTS idx_market_status_type ON public.marketplace_items(status, item_type);

-- 6. EXPLICIT DATA API GRANTS (Required for all new Supabase tables since May 30 / Oct 30, 2026)
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.clinic_checklists,
  public.mentor_questions,
  public.mentor_answers,
  public.marketplace_items
TO anon, authenticated, service_role;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;

-- Phase 1 pilot mode: RLS off for quick MVP validation without OTP.
-- BEFORE scaling beyond your trusted early pilot (and ahead of India DPDP Rules enforcement in May 2027),
-- switch logins to Supabase Auth, enable RLS on all tables, and restrict anon write grants.
ALTER TABLE public.clinic_checklists DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.mentor_questions DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.mentor_answers DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketplace_items DISABLE ROW LEVEL SECURITY;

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

-- =========================================================================
-- Dental Guru Guide V3 — SAFE ADDITIVE MIGRATION
-- Run in Supabase Dashboard -> SQL Editor -> New Query -> Run
-- Adds password_hash, mobile_verified, and reserves seats ONLY after approval.
-- Safe on top of V1 / V2 / V2.2 (keeps all existing data intact).
-- =========================================================================

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS mobile_verified BOOLEAN DEFAULT FALSE;

CREATE OR REPLACE FUNCTION public.get_listing_seat_counts()
RETURNS TABLE(listing_id UUID, taken_count BIGINT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT b.listing_id, COUNT(*)::BIGINT AS taken_count
  FROM public.bookings_applications b
  WHERE b.status IN ('approved', 'paid', 'completed')
  GROUP BY b.listing_id;
$$;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.profiles,
  public.clinics,
  public.listings,
  public.bookings_applications
TO anon, authenticated, service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_listing_seat_counts() TO anon, authenticated, service_role;

ALTER TABLE public.profiles DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinics DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.listings DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings_applications DISABLE ROW LEVEL SECURITY;

-- =========================================================================
-- Dental Guru Guide V3.1 — RECOVERY EMAIL MIGRATION
-- Run in Supabase Dashboard -> SQL Editor -> New Query -> Run
-- Safe to run on top of existing tables (keeps all existing data intact).
-- =========================================================================

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email TEXT;

-- Normalize any non-null existing values safely
UPDATE public.profiles
SET email = LOWER(TRIM(email))
WHERE email IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_email_unique
  ON public.profiles (LOWER(email))
  WHERE email IS NOT NULL AND email <> '';

-- Ensure Data API GRANTs remain in place
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.profiles TO anon, authenticated, service_role;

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

-- =========================================================================
-- Dental Guru Guide V3.6 — STRUCTURED BATCH DATES & AUTO-HIDE EXPIRED
-- Run in Supabase Dashboard -> SQL Editor -> New Query -> Run
-- Safe additive migration (keeps all existing data intact).
-- =========================================================================

ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS batch_start_date DATE;
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS batch_end_date DATE;
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS auto_hide_expired BOOLEAN DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS idx_listings_batch_start_date
  ON public.listings (batch_start_date)
  WHERE batch_start_date IS NOT NULL;

-- Optional: manually close the older "Sat 26" batch directly in SQL if desired:
-- UPDATE public.listings
-- SET status = 'closed', batch_start_date = '2026-12-26', batch_end_date = '2026-12-27'
-- WHERE schedule_dates ILIKE '%Sat 26%' AND listing_type IN ('cohort_2day', 'cohort_7day', 'observership', 'mentorship');

-- =========================================================================
-- Dental Guru Guide V3.7 — CANONICAL AREAS & HOMONYMOUS CLINIC SUPPORT
-- Run in Supabase Dashboard -> SQL Editor -> New Query -> Run
-- Safe additive migration (keeps all clinics separate by UUID).
-- =========================================================================

ALTER TABLE public.clinics ADD COLUMN IF NOT EXISTS area_key TEXT;
ALTER TABLE public.clinics ADD COLUMN IF NOT EXISTS branch_label TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS area_key TEXT;
ALTER TABLE public.marketplace_items ADD COLUMN IF NOT EXISTS area_key TEXT;

CREATE INDEX IF NOT EXISTS idx_clinics_area_key ON public.clinics (area_key) WHERE area_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_profiles_area_key ON public.profiles (area_key) WHERE area_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_market_area_key ON public.marketplace_items (area_key) WHERE area_key IS NOT NULL;

-- Safe cleanup for existing casing / spelling duplicates (does NOT merge clinics!)
UPDATE public.clinics
SET
  area = 'HSR Layout',
  area_key = 'hsr_layout'
WHERE LOWER(REGEXP_REPLACE(TRIM(area), '[.,\-_]+', ' ', 'g')) IN ('hsr', 'hsr layout', 'h s r', 'h s r layout', 'hsr lyt')
   OR (pincode = '560102' AND LOWER(TRIM(area)) LIKE 'hsr%');

UPDATE public.profiles
SET
  area = 'HSR Layout',
  area_key = 'hsr_layout'
WHERE LOWER(REGEXP_REPLACE(TRIM(area), '[.,\-_]+', ' ', 'g')) IN ('hsr', 'hsr layout', 'h s r', 'h s r layout', 'hsr lyt')
   OR (pincode = '560102' AND LOWER(TRIM(area)) LIKE 'hsr%');

UPDATE public.marketplace_items
SET
  area = 'HSR Layout',
  area_key = 'hsr_layout'
WHERE LOWER(REGEXP_REPLACE(TRIM(area), '[.,\-_]+', ' ', 'g')) IN ('hsr', 'hsr layout', 'h s r', 'h s r layout', 'hsr lyt');

UPDATE public.clinics
SET area_key = TRIM(BOTH '_' FROM REGEXP_REPLACE(LOWER(TRIM(area)), '[^a-z0-9]+', '_', 'g'))
WHERE area_key IS NULL AND area IS NOT NULL AND TRIM(area) <> '';

UPDATE public.profiles
SET area_key = TRIM(BOTH '_' FROM REGEXP_REPLACE(LOWER(TRIM(area)), '[^a-z0-9]+', '_', 'g'))
WHERE area_key IS NULL AND area IS NOT NULL AND TRIM(area) <> '';

UPDATE public.marketplace_items
SET area_key = TRIM(BOTH '_' FROM REGEXP_REPLACE(LOWER(TRIM(area)), '[^a-z0-9]+', '_', 'g'))
WHERE area_key IS NULL AND area IS NOT NULL AND TRIM(area) <> '';

-- =========================================================================
-- Dental Guru Guide V3.8 — OFF-PEAK CHAIR RENTAL (PILOT)
-- Run in Supabase Dashboard -> SQL Editor -> New Query -> Run
-- Safe additive migration (keeps all existing data & clinics intact).
-- =========================================================================

DO $$
DECLARE
  con_name TEXT;
BEGIN
  FOR con_name IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND t.relname = 'listings'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) LIKE '%listing_type%'
  LOOP
    EXECUTE format('ALTER TABLE public.listings DROP CONSTRAINT %I', con_name);
  END LOOP;
END $$;

ALTER TABLE public.listings
  ADD CONSTRAINT listings_listing_type_check
  CHECK (listing_type IN (
    'cohort_2day',
    'cohort_7day',
    'observership',
    'mentorship',
    'specialty_shadowing',
    'job_associate',
    'job_visiting_mds',
    'job_assistant',
    'chair_rental'
  ));

ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS rental_meta JSONB DEFAULT '{}'::JSONB;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.listings, public.bookings_applications TO anon, authenticated, service_role;
