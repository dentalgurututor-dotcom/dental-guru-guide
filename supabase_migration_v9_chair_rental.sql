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
