// Converts a user-selected JPG/PNG photo into a compact WebP data URL in the browser.
export function convertFileToWebP(file, { maxWidth = 720, quality = 0.76, maxBytes = 95000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('Please choose a valid image file (JPG, PNG, or WebP).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not decode image.'));
      img.onload = () => {
        const ratio = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * ratio));
        const h = Math.max(1, Math.round(img.height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);

        let q = quality;
        let dataUrl = canvas.toDataURL('image/webp', q);
        if (!dataUrl.startsWith('data:image/webp')) {
          reject(new Error('This browser cannot encode WebP. Use a direct HTTPS photo URL instead.'));
          return;
        }
        while (dataUrl.length * 0.75 > maxBytes && q > 0.4) {
          q -= 0.1;
          dataUrl = canvas.toDataURL('image/webp', q);
        }
        const approxBytes = Math.round(dataUrl.length * 0.75);
        if (approxBytes > maxBytes) {
          reject(new Error('Photo is still too large after WebP compression. Try a simpler image or HTTPS URL.'));
          return;
        }
        resolve({ dataUrl, width: w, height: h, bytes: approxBytes });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
