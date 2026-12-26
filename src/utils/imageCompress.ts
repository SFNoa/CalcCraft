export interface CompressedImageResult {
  dataUrl: string;
  width: number;
  height: number;
  sizeKb: number;
}

/**
 * Compresses a handwritten photo in the browser via Canvas so mobile photos
 * (often 4–12 MB) shrink to ~120–250 KB JPEG before calling Vision LLMs.
 * Never persists the raw image to localStorage or Cloudflare D1.
 */
export async function compressHandwritingImage(
  file: Blob,
  maxDimension = 1280,
  quality = 0.82,
): Promise<CompressedImageResult> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('图片读取失败，请尝试换一张 JPG/PNG 照片。'));
      el.src = objectUrl;
    });

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) {
      throw new Error('图片尺寸无效，请重新拍摄或选择照片。');
    }

    const scale = Math.min(1, maxDimension / Math.max(srcW, srcH));
    const width = Math.max(1, Math.round(srcW * scale));
    const height = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('当前浏览器不支持 Canvas 图像压缩。');
    }

    // Fill white background in case PNG has transparency
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const base64Bytes = Math.round(((dataUrl.length - 'data:image/jpeg;base64,'.length) * 3) / 4);
    const sizeKb = Math.max(1, Math.round(base64Bytes / 1024));

    return { dataUrl, width, height, sizeKb };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
