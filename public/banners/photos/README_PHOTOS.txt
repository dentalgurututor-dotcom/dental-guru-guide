REAL, FREE, NO-WATERMARK PHOTOS — DROP-IN GUIDE (Dental Guru Guide v3.9)
==========================================================================
The site already uses the wide mockup layout on Home and every inner banner,
and automatically falls back to the built-in SVG banner if a photo file is missing.

Choose EITHER Option A (faster — paste direct URLs) OR Option B (fastest loading — local files):

OPTION A — Direct HTTPS URLs (no folder copy needed):
  1. Open Unsplash (unsplash.com), Pexels (pexels.com), or Pixabay (pixabay.com).
  2. Find a landscape photo with NO watermark and NO patient close-up/before-after.
  3. Right-click the photo -> Copy image address (must start with https://).
  4. Paste it into BANNER_MEDIA_URLS in src/config.js, save, and push.

OPTION B — Local WebP / JPG Files (recommended for offline PWA & speed):
  Save compressed landscape photos (~800x450 px, under 120 KB each) right here:
  - hero-hub.jpg       -> Search: "modern dental clinic interior chairs wide"
  - cohorts.jpg        -> Search: "dentist team consultation clinic monitor"
  - jobs.jpg           -> Search: "dentists collaborating modern clinic office"
  - clinics.jpg        -> Search: "dental clinic waiting room reception interior"
  - chair-rental.jpg   -> Search: "empty modern dental chair operatory daylight"
  - tools.jpg          -> Search: "sterilized dental instruments tray stainless"
  - learn.jpg          -> Search: "dental teeth jaw model study desk"
  - market.jpg         -> Search: "dental clinic equipment x ray autoclave"
  - my-clinic.jpg      -> Search: "dental office desk tablet clean interior"

  Then in src/config.js, change:
    export const USE_REAL_BANNER_PHOTOS = false;
  to:
    export const USE_REAL_BANNER_PHOTOS = true;
  (Change BANNER_PHOTO_EXT to 'webp' if you saved .webp files.)

TIP: You can also upload any downloaded real photos directly in chat and I will
optimize them to WebP, place them here, and flip USE_REAL_BANNER_PHOTOS = true for you.
