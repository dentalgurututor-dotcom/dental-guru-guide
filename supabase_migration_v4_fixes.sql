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
