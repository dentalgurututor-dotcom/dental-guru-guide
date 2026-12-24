-- =========================================================================
-- Dental Guru Guide V8 — Email OTP Migration
-- Run in Supabase Dashboard -> SQL Editor -> New Query -> Run
-- =========================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS email TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_email_unique
  ON public.profiles (LOWER(email))
  WHERE email IS NOT NULL;
