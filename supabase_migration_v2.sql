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
