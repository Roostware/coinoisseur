import { MAX_UPLOAD_BYTES } from "../../shared/types";

const MAX_DIMENSION = 2000;

/**
 * Shrinks a photo to at most 2000px on its longest side and re-encodes it as JPEG.
 * This keeps uploads small (cheaper storage, faster and cheaper OCR) and converts
 * formats the browser can decode (e.g. HEIC on Safari) into one the model accepts.
 */
export async function prepareReceiptImage(file: File): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("This browser can't read that image. Please use a JPEG or PNG photo.");
  }
  const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not process the image.");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  for (const quality of [0.85, 0.7, 0.55]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (blob && blob.size <= MAX_UPLOAD_BYTES) return blob;
  }
  throw new Error("The image is too large even after compression.");
}
