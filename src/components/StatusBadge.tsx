import type { ReceiptStatus } from "../../shared/types";
import { CheckIcon } from "@/components/landing/Icons";

const LABELS: Record<ReceiptStatus, string> = {
  PENDING: "Uploading",
  PROCESSING: "Reading…",
  PROCESSED: "Ready",
  FAILED: "Needs review",
};

/** Status chip. The state is always spelled out, never carried by color alone. */
export function StatusBadge({ status }: { status: ReceiptStatus }) {
  const base = "inline-flex items-center gap-1.5 rounded-mg-sm border px-2 py-1 text-xs leading-4 text-mg-ink whitespace-nowrap";
  if (status === "PROCESSED") {
    return (
      <span className={`${base} border-mg-ring bg-mg-wash`}>
        <span className="grid size-3.5 place-items-center rounded-full bg-mg-gold text-mg-on-gold">
          <CheckIcon size={10} />
        </span>
        {LABELS[status]}
      </span>
    );
  }
  const dot =
    status === "FAILED" ? "bg-mg-danger" : "bg-mg-gold motion-safe:animate-pulse";
  return (
    <span className={`${base} border-mg-border-strong`}>
      <span className={`size-2 rounded-full ${dot}`} aria-hidden="true" />
      {LABELS[status]}
    </span>
  );
}
