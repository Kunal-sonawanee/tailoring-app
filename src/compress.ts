// Shrinks a camera photo in the browser before upload (spec: "Photo rules").
// Longest side 1280 px, JPEG quality 0.7, aiming for 200 KB or less. Originals over 10 MB are refused.
// Logos use the same steps at 512 px, aiming for 80 KB.
export const MAX_ORIGINAL_BYTES = 10 * 1024 * 1024;
export const TARGET_BYTES = 200 * 1024;

export class PhotoTooBig extends Error {}

function toJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), "image/jpeg", quality),
  );
}

export function compressPhoto(file: File): Promise<Blob> {
  // Try the spec's settings first; only if still too big, step down.
  return shrink(file, TARGET_BYTES, [
    [1280, 0.7],
    [1280, 0.6],
    [1080, 0.6],
    [960, 0.5],
  ]);
}

export function compressLogo(file: File): Promise<Blob> {
  return shrink(file, 80 * 1024, [
    [512, 0.85],
    [512, 0.7],
    [384, 0.7],
  ]);
}

async function shrink(file: File, target: number, tries: [number, number][]): Promise<Blob> {
  if (file.size > MAX_ORIGINAL_BYTES) throw new PhotoTooBig();
  // from-image: respects the phone's rotation flag, so photos aren't sideways.
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  let blob: Blob | null = null;
  for (const [side, quality] of tries) {
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff"; // transparent PNGs become white, not black
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    blob = await toJpeg(canvas, quality);
    if (blob.size <= target) break;
  }
  bitmap.close();
  return blob!;
}
