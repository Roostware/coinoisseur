import Link from "next/link";
import type { Category, ReceiptSummary } from "../../../shared/types";
import { StatusBadge } from "@/components/StatusBadge";
import { formatCents, formatDate } from "@/lib/format";

/** Receipt list rows shared by the dashboard and the receipts page. */
export function ReceiptRows({
  receipts,
  categories,
  showBadge = "unfinished",
}: {
  receipts: ReceiptSummary[];
  categories: Category[] | undefined;
  /** "always" shows a status chip on every row; "unfinished" only on receipts that are not ready. */
  showBadge?: "always" | "unfinished";
}) {
  const byId = new Map(categories?.map((c) => [c.id, c]));
  return (
    <ul className="divide-y divide-mg-border">
      {receipts.map((r) => {
        const cat = r.categoryId ? byId.get(r.categoryId) : undefined;
        return (
          <li key={r.id}>
            <Link
              href={`/receipts/view/?id=${r.id}`}
              className="mg-focus mg-row flex min-h-[64px] items-center justify-between gap-4 rounded-mg-sm px-3 py-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium leading-5 text-mg-ink">{r.merchant ?? "Receipt"}</p>
                <p className="mt-0.5 flex items-center gap-2 text-xs leading-[18px] text-mg-muted">
                  {cat && <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: cat.color }} aria-hidden="true" />}
                  <span className="truncate">
                    {formatDate(r.purchaseDate)}
                    {cat ? ` · ${cat.name}` : r.status === "PROCESSED" ? " · Uncategorized" : ""}
                  </span>
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                {(showBadge === "always" || r.status !== "PROCESSED") && <StatusBadge status={r.status} />}
                <span className="min-w-[72px] text-right text-sm font-medium tabular-nums text-mg-ink">
                  {formatCents(r.totalCents, r.currency)}
                </span>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
