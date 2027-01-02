// Enough detail for small print; the vision model downsizes larger images anyway
const MAX_PIXELS = 4_000_000;
const MAX_BYTES = 2 * 1024 * 1024; // Same limit as functions/main.py
const JPEG_QUALITIES = [0.85, 0.7, 0.5];

/**
 * Re-encode a receipt photo as a JPEG small enough for the backend.
 * Rejects if the browser cannot decode the image.
 */
export async function prepareReceiptImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);

  const scale = Math.min(
    1,
    Math.sqrt(MAX_PIXELS / (bitmap.width * bitmap.height)),
  );
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));

  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas is not available');

  // JPEG has no transparency: without this, transparent areas turn black
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  let blob: Blob | null = null;
  for (const quality of JPEG_QUALITIES) {
    blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', quality),
    );
    if (blob && blob.size <= MAX_BYTES) break;
  }

  if (!blob) throw new Error('Image could not be encoded');
  return blob;
}
