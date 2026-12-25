# Dental Guru Guide V3.2

1. Extract into C:\Users\eNGe Experience\Desktop\dental-guru-guide and click Replace files (.env.local untouched).
2. Run supabase_migration_v6_production.sql in Supabase SQL Editor (plus v4/v5 if not run yet).
   Do NOT run supabase_enable_rls_prod.sql until all users are migrated to Supabase Auth.
3. Run npm test (Node 22+), then push to GitHub.
