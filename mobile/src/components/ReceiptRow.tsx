import type { ReceiptSummary } from "../../../shared/types";

/** Refresh every few seconds while any receipt is still being read. */
export const pollWhileReading = (latest?: { receipts: ReceiptSummary[] }) =>
  latest?.receipts.some((r) => r.status === "PENDING" || r.status === "PROCESSING") ? 3000 : 0;
