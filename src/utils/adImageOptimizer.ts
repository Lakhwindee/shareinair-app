/**
 * Ad Image Optimizer & Screen Fit Processor for ShareInAir Campaigns
 * Standardizes all uploaded ad creatives to perfect 16:9 widescreen Full HD (1920x1080)
 * ensuring zero screen distortion, zero letterboxing, and perfect fit across all monitor sizes.
 */

export interface ProcessedAdImage {
  file: File;
  dataUrl: string;
  width: number;
  height: number;
  aspectRatio: string;
  originalDimensions: string;
  wasCropped: boolean;
}

export const TARGET_AD_WIDTH = 1920;
export const TARGET_AD_HEIGHT = 1080;
export const STANDARD_ASPECT_RATIO = 16 / 9; // 1.777...

/**
 * Loads an image file, calculates center-crop cover math,
 * and renders onto a pristine 16:9 standard canvas.
 */
export async function validateAndFitAdImage(file: File): Promise<ProcessedAdImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please select a valid image file (JPG, PNG, WebP).');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Failed to decode image data.'));
      img.onload = () => {
        const origW = img.naturalWidth || img.width;
        const origH = img.naturalHeight || img.height;
        const originalDimensions = `${origW}x${origH}`;

        // Determine output dimensions: maintain 16:9 ratio with minimum 1920x1080
        let targetW = TARGET_AD_WIDTH;
        let targetH = TARGET_AD_HEIGHT;

        // If source is high-res (e.g. 2560x1440 or 3840x2160), scale canvas up while keeping 16:9
        if (origW >= 2560 && origH >= 1440) {
          targetW = 2560;
          targetH = 1440;
        }

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');

        if (!ctx) {
          reject(new Error('Canvas 2D context unavailable'));
          return;
        }

        // Enable high-quality scaling algorithms
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        // Object-cover calculation (Center Crop)
        const srcRatio = origW / origH;
        const targetRatio = targetW / targetH;
        let renderW = targetW;
        let renderH = targetH;
        let offsetX = 0;
        let offsetY = 0;

        if (srcRatio > targetRatio) {
          // Source is wider than 16:9 -> match height, crop sides
          renderH = targetH;
          renderW = Math.round(origW * (targetH / origH));
          offsetX = Math.round((targetW - renderW) / 2);
        } else {
          // Source is taller than 16:9 -> match width, crop top/bottom
          renderW = targetW;
          renderH = Math.round(origH * (targetW / origW));
          offsetY = Math.round((targetH - renderH) / 2);
        }

        // Draw centered and covered
        ctx.drawImage(img, offsetX, offsetY, renderW, renderH);

        const wasCropped = Math.abs(srcRatio - targetRatio) > 0.05;

        // Export as optimized high-compatibility JPEG (standard for all browsers/platforms)
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('Failed to generate optimized image blob.'));
              return;
            }

            const optimizedFile = new File([blob], file.name.replace(/\.[^/.]+$/, '') + '-16x9.jpg', {
              type: 'image/jpeg',
              lastModified: Date.now(),
            });

            const dataUrl = canvas.toDataURL('image/jpeg', 0.88);

            resolve({
              file: optimizedFile,
              dataUrl,
              width: targetW,
              height: targetH,
              aspectRatio: '16:9',
              originalDimensions,
              wasCropped,
            });
          },
          'image/jpeg',
          0.88
        );
      };

      img.src = reader.result as string;
    };

    reader.readAsDataURL(file);
  });
}
