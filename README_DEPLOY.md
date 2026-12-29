# Dental Guru Guide V3.8 (Self-Explanatory Banners, Clearer Cost Labels, Real-Photo Drop-In & Off-Peak Chair Rental Pilot)

1. Extract into C:\Users\eNGe Experience\Desktop\dental-guru-guide and click Replace files (.env.local untouched).
2. Run supabase_migration_v9_chair_rental.sql in Supabase SQL Editor (safe additive migration; frontend shows sample previews safely if run later).
3. Optional real photos: drop free watermark-free JPG/WebP photos into public/banners/photos/ (see README_PHOTOS.txt) and flip USE_REAL_BANNER_PHOTOS = true in src/config.js.
4. Run npm test && npm run build, then push to GitHub.
