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
