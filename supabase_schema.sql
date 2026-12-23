-- =========================================================================
-- Dental Guru Guide (3-Tab PWA) — Supabase Schema & 2026 Safe Migration
-- Safe to run on BOTH a brand-new project AND an existing 4-table project.
-- Run inside: Supabase Dashboard -> SQL Editor -> New Query -> Run
-- =========================================================================

-- 1. Profiles (Clinics, Final-Year/Interns, Registered BDS, MDS, Admin)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role TEXT NOT NULL CHECK (role IN ('clinic', 'student_intern', 'bds', 'mds', 'admin')),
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

-- 2. Opt-in Clinics Directory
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

-- Add Phase 2 columns non-destructively
ALTER TABLE public.clinics ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.clinics ADD COLUMN IF NOT EXISTS equipment_tags TEXT[] DEFAULT '{}'::TEXT[];
ALTER TABLE public.clinics ADD COLUMN IF NOT EXISTS is_verified BOOLEAN DEFAULT FALSE;

-- 3. Listings (Immersion Cohorts, Mentorships, Associate & Visiting MDS Jobs)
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

-- Add Phase 2 cohort/job columns non-destructively
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS max_seats INT DEFAULT 4;
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS schedule_dates TEXT;
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS case_tags TEXT[] DEFAULT '{}'::TEXT[];
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS salary_info TEXT;

-- Safely refresh listing_type CHECK constraint if table already existed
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
    'job_visiting_mds'
  ));

-- 4. Applications & Cohort Seat Requests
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

-- 5. Indexes for snappy area/pincode filtering
CREATE INDEX IF NOT EXISTS idx_clinics_pincode ON public.clinics(pincode);
CREATE INDEX IF NOT EXISTS idx_clinics_area ON public.clinics(area);
CREATE INDEX IF NOT EXISTS idx_listings_type_status ON public.listings(listing_type, status);
CREATE INDEX IF NOT EXISTS idx_bookings_listing_status ON public.bookings_applications(listing_id, status);

-- 6. Seat Count RPC (exposes only aggregate counts, never candidate PII)
CREATE OR REPLACE FUNCTION public.get_listing_seat_counts()
RETURNS TABLE(listing_id UUID, taken_count BIGINT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT b.listing_id, COUNT(*)::BIGINT AS taken_count
  FROM public.bookings_applications b
  WHERE b.status IN ('pending', 'approved', 'paid', 'completed')
  GROUP BY b.listing_id;
$$;

-- 7. EXPLICIT DATA API GRANTS (Required by Supabase since May 30 / Oct 30, 2026)
-- Without these, new tables return Postgres error 42501: permission denied.
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.profiles,
  public.clinics,
  public.listings,
  public.bookings_applications
TO anon, authenticated, service_role;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_listing_seat_counts() TO anon, authenticated, service_role;

-- 8. Phase 1 Pilot vs Production Security Note
-- For the quick pilot (phone-only lookup without OTP), RLS stays off so the
-- MVP works immediately. BEFORE scaling beyond your trusted initial pilot
-- (and ahead of DPDP Rules enforcement in May 2027), switch logins to
-- Supabase Auth, enable RLS on all 4 tables, and revoke direct anon writes
-- on profiles/clinics/listings/bookings_applications.
ALTER TABLE public.profiles DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinics DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.listings DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings_applications DISABLE ROW LEVEL SECURITY;
