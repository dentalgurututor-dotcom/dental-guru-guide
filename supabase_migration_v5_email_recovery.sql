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
