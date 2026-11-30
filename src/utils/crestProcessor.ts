/**
 * Loads the school emblem (`gerb.png`) and cleanly extracts its circular heraldic
 * shield onto a transparent high-resolution canvas so that black square corners
 * never appear in the intro splash or the top-left 3D WebGL emblem.
 */
export async function prepareTransparentCrestUrl(sourceUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      try {
        const size = 1024;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(sourceUrl);
          return;
        }

        const cx = size / 2;
        const cy = size / 2;
        // Clip precisely to the outer white circular rim of the school emblem
        const radius = size * 0.494;

        ctx.clearRect(0, 0, size, size);
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, size, size);
        ctx.restore();

        // Subtle anti-aliased inner hairline rim for crisp silhouette over dark obsidian
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, radius - 1.5, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();

        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(sourceUrl);
      }
    };

    img.onerror = () => resolve(sourceUrl);
    img.src = sourceUrl;
  });
}
