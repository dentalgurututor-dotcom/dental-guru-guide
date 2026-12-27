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
