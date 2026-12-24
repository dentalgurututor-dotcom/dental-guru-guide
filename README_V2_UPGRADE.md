# Dental Guru Guide V2 (Full Hub) — Drop-In Upgrade Guide

**Your `.env.local` is NOT included in this ZIP** on purpose, so extracting it over your existing folder keeps your working `jsaripktssizhprzemlz` Supabase URL, Publishable Key, Admin PIN, and WhatsApp number intact.

## 1. Copy into Your Existing Desktop Folder
Extract `dental-guru-guide-v2.zip` directly over:
`C:\Users\eNGe Experience\Desktop\dental-guru-guide`
and choose **Replace files in the destination** when Windows asks.

*(No extra npm packages were added — `package.json` keeps React 19.3.1, @supabase/supabase-js 2.121.0, Vite 6.4.6, and @vitejs/plugin-react 4.7.0, so builds stay tiny and fast.)*

## 2. Run the Additive V2 SQL Migration in Supabase
1. Open your Supabase Dashboard (`jsaripktssizhprzemlz`) -> **SQL Editor** -> **New Query**.
2. Paste the entire contents of `supabase_migration_v2.sql` and click **Run**.
   - Safe on your existing database (keeps all existing profiles, clinics, listings, and bookings).
   - Adds `assistant` role, `job_assistant` listing type, MDS consultant profile fields, plus 4 new tables (`clinic_checklists`, `mentor_questions`, `mentor_answers`, `marketplace_items`) with explicit 2026 Data API `GRANT` statements.

## 3. Test Locally
Open Command Prompt:
```cmd
cd /d "%USERPROFILE%\Desktop\dental-guru-guide"
npm run dev
```
Open `http://localhost:5173` and check the new Home dashboard, Cohorts + Logbook/Certificate PDF, Jobs & Visiting MDS, Clinic Cost Calculator, Daily Ops Checklist, Assistant Academy, Daily Quiz, Ask a Mentor, and Equipment Market.

## 4. Push to GitHub (Auto-Deploys on Vercel!)
```cmd
cd /d "%USERPROFILE%\Desktop\dental-guru-guide"
git add .
git commit -m "Upgrade Dental Guru Guide to V2 Full Hub"
git push origin main
```
Vercel automatically rebuilds `dental-guru-guide.vercel.app` using your saved Environment Variables!

## Pilot Security Reminder
RLS stays disabled for quick early pilot testing without OTP login. Before scaling past your trusted initial pilot (and ahead of India DPDP Rules enforcement in May 2027), switch logins to Supabase Auth, enable RLS on all tables, and move admin actions behind authenticated server-side policies.
