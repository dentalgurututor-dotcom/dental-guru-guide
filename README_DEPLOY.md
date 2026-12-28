# Dental Guru Guide V3.7 (Canonical Areas & Separate Homonymous Clinics)

1. Extract into C:\Users\eNGe Experience\Desktop\dental-guru-guide and click Replace files (.env.local untouched).
2. Run supabase_migration_v8_canonical_areas.sql in Supabase SQL Editor (cleans up existing "Hsr Layout" -> "HSR Layout" and adds area_key + branch_label while keeping all clinics separate).
3. Run npm test && npm run build, then push to GitHub.
