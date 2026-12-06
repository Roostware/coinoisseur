import type { ReceiptStatus } from "../../shared/types";

const STYLES: Record<ReceiptStatus, string> = {
  PENDING: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  PROCESSING: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
  PROCESSED: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  FAILED: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
};

const LABELS: Record<ReceiptStatus, string> = {
  PENDING: "Uploading",
  PROCESSING: "Reading…",
  PROCESSED: "Ready",
  FAILED: "Needs review",
};

export function StatusBadge({ status }: { status: ReceiptStatus }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STYLES[status]}`}>{LABELS[status]}</span>;
}
