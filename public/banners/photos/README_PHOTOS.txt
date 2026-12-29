REAL PHOTO DROP-IN FOLDER (Optional — Free, No-Watermark Stock or Your Own Phone Photos)
========================================================================================
To swap the built-in SVG explainer banners for real dental photos:

1. Download free commercial-use, watermark-free photos from:
   - Unsplash (unsplash.com)
   - Pexels (pexels.com)
   - Pixabay (pixabay.com)
   OR snap daylight smartphone photos of an empty operatory chair, sterilized tray & desk.
   TIP: Keep photos free of patient faces, live procedures, and before/after shots.
   Resize/compress to ~16:10 (e.g. 640x400 px, WebP or JPG under 120 KB).

2. Save them right inside this folder (public/banners/photos/) with these exact names:
   - hero-hub.jpg       (modern clean empty dental clinic interior / chair)
   - cohorts.jpg        (clean dental operatory monitor / typodont study model / loupes)
   - jobs.jpg           (bright dental clinic consultation desk / teamwork stethoscope)
   - clinics.jpg        (clean dental clinic waiting room / reception / multi-chair room)
   - chair-rental.jpg   (empty sterilized dental chair ready for next procedure)
   - tools.jpg          (clean dental handpieces / instrument tray / calculator desk)
   - learn.jpg          (dental jaw model / typodont / textbook & tablet study desk)
   - market.jpg         (clean dental autoclave / RVG / chair equipment close-up)
   - my-clinic.jpg      (clinic owner desk / neat operatory setup)

   (If you use .webp files instead of .jpg, set BANNER_PHOTO_EXT = 'webp' in src/config.js.)

3. In src/config.js, change:
   export const USE_REAL_BANNER_PHOTOS = false;
   --> to:
   export const USE_REAL_BANNER_PHOTOS = true;

4. Run npm run build and push to GitHub.
