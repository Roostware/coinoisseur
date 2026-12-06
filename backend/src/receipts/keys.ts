import type { UploadContentType } from "../../../shared/types";

const EXTENSIONS: Record<UploadContentType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Cognito user IDs (sub) are UUIDs; anything else is rejected so keys cannot traverse prefixes.
const KEY_RE = /^receipts\/([0-9a-f-]{36})\/([0-9a-f-]{36})\.(jpg|png|webp)$/i;

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

/** Builds the S3 key from server-side values only (never from client input). */
export function receiptImageKey(userId: string, receiptId: string, contentType: UploadContentType): string {
  if (!isUuid(userId) || !isUuid(receiptId)) throw new Error("Invalid id for receipt key");
  return `receipts/${userId}/${receiptId}.${EXTENSIONS[contentType]}`;
}

export function parseReceiptImageKey(key: string): { userId: string; receiptId: string } | null {
  const m = KEY_RE.exec(key);
  if (!m || !isUuid(m[1]!) || !isUuid(m[2]!)) return null;
  return { userId: m[1]!, receiptId: m[2]! };
}
