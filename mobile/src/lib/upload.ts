import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { MAX_UPLOAD_BYTES, type UploadTicket } from "../../../shared/types";
import { api } from "./api";

const MAX_DIMENSION = 2000;

/**
 * Same pipeline as the website: shrink to 2000px on the long side and re-encode as JPEG (also
 * turns HEIC/WebP photos into something the reader accepts), ask the API for a presigned upload,
 * then POST the file straight to S3. Returns the new receipt's id; the receipt screen shows the
 * reading progress.
 */
export async function uploadReceipt(uri: string, width: number, height: number): Promise<string> {
  const scale = Math.min(1, MAX_DIMENSION / Math.max(width, height));
  const ctx = ImageManipulator.manipulate(uri);
  if (scale < 1) ctx.resize(width >= height ? { width: Math.round(width * scale) } : { height: Math.round(height * scale) });
  const rendered = await ctx.renderAsync();

  let file: { uri: string; size: number } | null = null;
  for (const quality of [0.85, 0.7, 0.55]) {
    const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: quality });
    const size = (await (await fetch(saved.uri)).blob()).size;
    if (size <= MAX_UPLOAD_BYTES) {
      file = { uri: saved.uri, size };
      break;
    }
  }
  if (!file) throw new Error("The image is too large even after compression.");

  const ticket = await api<UploadTicket>("/api/receipts/uploads", {
    method: "POST",
    body: { contentType: "image/jpeg", size: file.size },
  });
  const form = new FormData();
  for (const [k, v] of Object.entries(ticket.fields)) form.append(k, v);
  // React Native streams a { uri, name, type } part from disk. It must be the last field.
  form.append("file", { uri: file.uri, name: "receipt.jpg", type: "image/jpeg" } as unknown as Blob);
  const res = await fetch(ticket.url, { method: "POST", body: form });
  if (!res.ok) throw new Error(`Upload failed (${res.status})`);
  return ticket.receiptId;
}
