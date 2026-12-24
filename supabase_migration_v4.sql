-- =========================================================================
-- Dental Guru Guide V4 — ADDITIVE MIGRATION (Safe to re-run)
-- Adds UTR / payment_ref, cancellation fields, and post-cohort reviews.
-- =========================================================================

ALTER TABLE public.bookings_applications
  ADD COLUMN IF NOT EXISTS payment_ref TEXT,
  ADD COLUMN IF NOT EXISTS payment_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cancellation_reason TEXT,
  ADD COLUMN IF NOT EXISTS review_rating INT CHECK (review_rating BETWEEN 1 AND 5),
  ADD COLUMN IF NOT EXISTS review_text TEXT,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

-- Refresh seat count RPC so ONLY paid/completed bookings count as booked
CREATE OR REPLACE FUNCTION public.get_listing_seat_counts()
RETURNS TABLE(listing_id UUID, taken_count BIGINT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT b.listing_id, COUNT(*)::BIGINT AS taken_count
  FROM public.bookings_applications b
  WHERE b.status IN ('paid', 'completed')
  GROUP BY b.listing_id;
$$;
