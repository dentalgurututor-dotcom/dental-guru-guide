-- =========================================================================
-- OPTIONAL: RUN ONLY *AFTER* MIGRATING ALL LOGINS TO SUPABASE AUTH
-- Do NOT run this while your pilot still uses phone+password lookup on public.profiles
-- without Supabase Auth sessions, or frontend queries will be blocked by RLS.
-- =========================================================================

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL;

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

CREATE POLICY "profiles_self_read_or_admin" ON public.profiles
  FOR SELECT USING (auth_user_id = auth.uid() OR public.is_app_admin());

CREATE POLICY "profiles_self_update_or_admin" ON public.profiles
  FOR UPDATE USING (auth_user_id = auth.uid() OR public.is_app_admin());

CREATE POLICY "public_open_clinics_read" ON public.clinics
  FOR SELECT USING (TRUE);

CREATE POLICY "clinic_owner_write" ON public.clinics
  FOR ALL USING (
    owner_id IN (SELECT id FROM public.profiles WHERE auth_user_id = auth.uid())
    OR public.is_app_admin()
  );

CREATE POLICY "public_open_listings_read" ON public.listings
  FOR SELECT USING (status = 'open' OR public.is_app_admin());

CREATE POLICY "bookings_self_or_admin" ON public.bookings_applications
  FOR SELECT USING (
    candidate_id IN (SELECT id FROM public.profiles WHERE auth_user_id = auth.uid())
    OR public.is_app_admin()
  );

CREATE POLICY "audit_admin_only" ON public.audit_logs
  FOR SELECT USING (public.is_app_admin());

REVOKE INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public FROM anon;
