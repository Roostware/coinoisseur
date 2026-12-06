"use client";

import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import type { Category, ReceiptSummary } from "../../../shared/types";
import { AppShell } from "@/components/AppShell";
import { ReceiptUploader } from "@/components/ReceiptUploader";
import { StatusBadge } from "@/components/StatusBadge";
import { fetcher } from "@/lib/api";
import { formatCents, formatDate } from "@/lib/format";

export default function ReceiptsPage() {
  const [month, setMonth] = useState("");
  const key = `/api/receipts?limit=200${month ? `&month=${month}` : ""}`;
  const { data, error } = useSWR<{ receipts: ReceiptSummary[] }>(key, fetcher, {
    // Keep refreshing while any receipt is still being read.
    refreshInterval: (latest) =>
      latest?.receipts.some((r) => r.status === "PENDING" || r.status === "PROCESSING") ? 3000 : 0,
  });
  const { data: cats } = useSWR<{ categories: Category[] }>("/api/categories", fetcher);
  const categoryName = (id: string | null) => cats?.categories.find((c) => c.id === id)?.name ?? "Uncategorized";

  return (
    <AppShell>
      <div className="grid gap-8 md:grid-cols-[1fr_320px]">
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h1 className="text-lg font-semibold">Receipts</h1>
            <label className="flex items-center gap-2 text-sm text-zinc-500">
              Month
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="rounded-md border border-zinc-300 bg-transparent px-2 py-1 dark:border-zinc-700"
              />
            </label>
          </div>
          {error && <p className="text-sm text-red-600">{error.message}</p>}
          {!data && !error && <p className="text-sm text-zinc-500">Loading…</p>}
          {data?.receipts.length === 0 && <p className="text-sm text-zinc-500">No receipts found.</p>}
          <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {data?.receipts.map((r) => (
              <li key={r.id}>
                <Link
                  href={`/receipts/view/?id=${r.id}`}
                  className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{r.merchant ?? "Receipt"}</p>
                    <p className="text-sm text-zinc-500">
                      {formatDate(r.purchaseDate)} · {categoryName(r.categoryId)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <StatusBadge status={r.status} />
                    <span className="w-24 text-right tabular-nums">{formatCents(r.totalCents, r.currency)}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <aside>
          <ReceiptUploader />
        </aside>
      </div>
    </AppShell>
  );
}
