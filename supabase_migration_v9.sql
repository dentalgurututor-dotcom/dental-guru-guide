-- =========================================================================
-- Dental Guru Guide V9 — Password Login Migration
-- Run in Supabase Dashboard -> SQL Editor -> New Query -> Run
-- =========================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS password_hash TEXT;
