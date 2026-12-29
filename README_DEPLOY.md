# Dental Guru Guide V3.9 (Wide Banner Layout + Top-Left Hero + Real-Photo Drop-In)

1. Extract into C:\Users\eNGe Experience\Desktop\dental-guru-guide and click Replace files (.env.local untouched).
2. Add real no-watermark photos via EITHER:
   - BANNER_MEDIA_URLS in src/config.js (paste direct https:// URLs from Unsplash/Pexels/Pixabay), OR
   - Save files in public/banners/photos/ (see README_PHOTOS.txt) and flip USE_REAL_BANNER_PHOTOS = true.
   Missing/broken files auto-fallback to the built-in SVG banner.
3. No new SQL migration needed if you already ran v9.
4. Run npm test && npm run build, then push to GitHub.
