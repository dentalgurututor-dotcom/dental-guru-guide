-- =========================================================================
-- MAIT Medical AI Tech — Full RLS Lock-Down (All 10 public tables)
-- Run in Supabase SQL Editor AFTER creating your admin Auth user & profile.
-- =========================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.is_app_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE auth_user_id = auth.uid() AND role = 'admin'
  );
$$;

-- Enable RLS on all 10 tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinic_checklists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mentor_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mentor_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketplace_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monetization_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Drop old policies cleanly if re-running
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I;', r.policyname, r.schemaname, r.tablename);
  END LOOP;
END $$;

-- 1. profiles
CREATE POLICY "profiles_self_or_admin_select" ON public.profiles
  FOR SELECT USING (auth_user_id = auth.uid() OR public.is_app_admin());
CREATE POLICY "profiles_self_insert" ON public.profiles
  FOR INSERT WITH CHECK (auth_user_id = auth.uid() OR public.is_app_admin());
CREATE POLICY "profiles_self_or_admin_update" ON public.profiles
  FOR UPDATE USING (auth_user_id = auth.uid() OR public.is_app_admin());

-- 2. clinics (public read for opt-in directory, owner/admin write)
CREATE POLICY "clinics_public_select" ON public.clinics
  FOR SELECT USING (TRUE);
CREATE POLICY "clinics_owner_or_admin_all" ON public.clinics
  FOR ALL USING (
    owner_id IN (SELECT id FROM public.profiles WHERE auth_user_id = auth.uid())
    OR public.is_app_admin()
  );

-- 3. listings (public read open listings, owner/admin write)
CREATE POLICY "listings_public_select" ON public.listings
  FOR SELECT USING (status = 'open' OR public.is_app_admin());
CREATE POLICY "listings_auth_write" ON public.listings
  FOR ALL USING (auth.uid() IS NOT NULL AND (
    clinic_id IN (
      SELECT id FROM public.clinics
      WHERE owner_id IN (SELECT id FROM public.profiles WHERE auth_user_id = auth.uid())
    )
    OR public.is_app_admin()
  ));

-- 4. bookings_applications (candidate, clinic owner, or admin)
CREATE POLICY "bookings_select" ON public.bookings_applications
  FOR SELECT USING (
    candidate_id IN (SELECT id FROM public.profiles WHERE auth_user_id = auth.uid())
    OR public.is_app_admin()
  );
CREATE POLICY "bookings_insert" ON public.bookings_applications
  FOR INSERT WITH CHECK (
    candidate_id IN (SELECT id FROM public.profiles WHERE auth_user_id = auth.uid())
    OR public.is_app_admin()
  );
CREATE POLICY "bookings_update_admin_or_self" ON public.bookings_applications
  FOR UPDATE USING (
    candidate_id IN (SELECT id FROM public.profiles WHERE auth_user_id = auth.uid())
    OR public.is_app_admin()
  );

-- 5. clinic_checklists
CREATE POLICY "checklists_auth_or_admin" ON public.clinic_checklists
  FOR ALL USING (auth.uid() IS NOT NULL OR public.is_app_admin());

-- 6. mentor_questions & mentor_answers (public read, authenticated write)
CREATE POLICY "mentor_q_public_select" ON public.mentor_questions FOR SELECT USING (TRUE);
CREATE POLICY "mentor_q_auth_write" ON public.mentor_questions FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "mentor_a_public_select" ON public.mentor_answers FOR SELECT USING (TRUE);
CREATE POLICY "mentor_a_auth_write" ON public.mentor_answers FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- 7. marketplace_items (public read, authenticated write)
CREATE POLICY "market_public_select" ON public.marketplace_items FOR SELECT USING (TRUE);
CREATE POLICY "market_auth_write" ON public.marketplace_items FOR ALL USING (auth.uid() IS NOT NULL OR public.is_app_admin());

-- 8. monetization_requests (authenticated insert, admin manage)
CREATE POLICY "monetization_insert" ON public.monetization_requests FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "monetization_admin_select" ON public.monetization_requests FOR SELECT USING (public.is_app_admin());
CREATE POLICY "monetization_admin_update" ON public.monetization_requests FOR UPDATE USING (public.is_app_admin());

-- 9. audit_logs (admin read only, authenticated append)
CREATE POLICY "audit_admin_select" ON public.audit_logs FOR SELECT USING (public.is_app_admin());
CREATE POLICY "audit_insert_auth" ON public.audit_logs FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- Prevent anonymous writes across public schema
REVOKE INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public FROM anon;
