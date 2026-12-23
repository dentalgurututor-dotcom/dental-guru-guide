# Dental Guru Guide — Clean Desktop Setup & Deployment Guide

Repository: https://github.com/dentalgurututor-dotcom/dental-guru-guide
GitHub account: https://github.com/dentalgurututor-dotcom
Supabase/Vercel Gmail: dentalgurututor@gmail.com

## 1. Extract onto Desktop
Create a folder on your Desktop named `dental-guru-guide`:
`C:\Users\eNGe Experience\Desktop\dental-guru-guide`

Extract this ZIP directly inside that folder so `package.json` sits directly at:
`C:\Users\eNGe Experience\Desktop\dental-guru-guide\package.json`
(not inside an extra nested subfolder).

## 2. Install Dependencies
Open Command Prompt (`Win + R` -> `cmd`) and run:

```cmd
cd /d "%USERPROFILE%\Desktop\dental-guru-guide"
npm install
```

## 3. Create a Brand-New Supabase Project
1. Sign into https://supabase.com/dashboard with `dentalgurututor@gmail.com`.
2. Click **New project**:
   - Name: `dental-guru-guide`
   - Region: **South Asia (Mumbai) — `ap-south-1`** (lowest latency for India)
   - Save your database password somewhere safe.
3. Once it finishes provisioning (~1–2 minutes), open **SQL Editor** -> **New Query**, paste the full contents of `supabase_schema.sql`, and click **Run**.
   *(Includes the explicit `GRANT` statements required by Supabase Data API for new tables since May 30, 2026.)*
4. Click **Connect** at the top (or go to **Settings -> API Keys**) and copy:
   - Your new **Project URL** (`https://xxxxxxxxxxxx.supabase.co`)
   - Your new **Publishable key** (`sb_publishable_...`)
5. Open `.env.local` in VS Code and fill in:
   - `VITE_SUPABASE_URL` = your new Project URL
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = your new `sb_publishable_...` key
   - `VITE_ADMIN_PIN` = your private PIN (change from `2026`)
   - `VITE_ORGANIZER_WHATSAPP` = your 12-digit WhatsApp number without `+` (e.g. `919876543210`)
6. Run locally to confirm it loads at `http://localhost:5173`:

```cmd
npm run dev
```

*(Keep Vite bound to localhost — do not add `--host`.)*

## 4. Push to GitHub (`dentalgurututor-dotcom/dental-guru-guide`)
Run inside a separate Chrome profile signed into `dentalgurututor@gmail.com` / `dentalgurututor-dotcom`:

```cmd
cd /d "%USERPROFILE%\Desktop\dental-guru-guide"
git init
git config --local user.name "dentalgurututor-dotcom"
git config --local user.email "dentalgurututor@gmail.com"
git add .
git commit -m "Initial Dental Guru Guide 3-tab PWA"
git branch -M main
git remote add origin https://dentalgurututor-dotcom@github.com/dentalgurututor-dotcom/dental-guru-guide.git
git push -u origin main
```

- `--local` leaves your global Git config for old projects untouched.
- `.gitignore` already excludes `.env.local` and `node_modules`.
- If the repo already has an initial commit on GitHub, run `git pull origin main --allow-unrelated-histories`, then `git push -u origin main`.

## 5. Deploy on Vercel (New Account Linked to `dentalgurututor-dotcom`)
1. In the `dentalgurututor@gmail.com` Chrome profile, open https://vercel.com and sign up with **Continue with GitHub** (`dentalgurututor-dotcom`).
2. Click **Add New -> Project** -> **Import** `dental-guru-guide`.
3. Under **Environment Variables**, add the same 4 variables from `.env.local`:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
   - `VITE_ADMIN_PIN`
   - `VITE_ORGANIZER_WHATSAPP`
4. Click **Deploy**.
