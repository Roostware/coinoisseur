"use client";

import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import type { MonthSummary, ReceiptSummary } from "../../../shared/types";
import { AppShell } from "@/components/AppShell";
import { ReceiptUploader } from "@/components/ReceiptUploader";
import { StatusBadge } from "@/components/StatusBadge";
import { fetcher } from "@/lib/api";
import { currentMonth, formatCents, formatDate, monthLabel, shiftMonth } from "@/lib/format";

function Summary({ month }: { month: string }) {
  const { data, error } = useSWR<{ summary: MonthSummary }>(`/api/summary?month=${month}`, fetcher);
  if (error) return <p className="text-sm text-red-600">{error.message}</p>;
  if (!data) return <p className="text-sm text-zinc-500">Loading…</p>;
  const { summary } = data;
  const rows = summary.categories.filter((c) => c.spentCents > 0 || c.monthlyLimitCents);

  return (
    <div>
      <p className="text-3xl font-semibold">{formatCents(summary.totalSpentCents)}</p>
      <p className="text-sm text-zinc-500">spent in {monthLabel(month)}</p>
      <ul className="mt-6 space-y-4">
        {rows.length === 0 && <li className="text-sm text-zinc-500">No spending recorded this month yet.</li>}
        {rows.map((c) => {
          const limit = c.monthlyLimitCents;
          const pct = limit ? Math.min(100, Math.round((c.spentCents / limit) * 100)) : 0;
          const over = limit !== null && c.spentCents > limit;
          return (
            <li key={c.categoryId ?? "none"}>
              <div className="flex items-baseline justify-between text-sm">
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                  {c.name}
                </span>
                <span className={over ? "font-medium text-red-600" : "text-zinc-600 dark:text-zinc-400"}>
                  {formatCents(c.spentCents)}
                  {limit !== null && ` of ${formatCents(limit)}`}
                </span>
              </div>
              {limit !== null && (
                <div className="mt-1.5 h-2 rounded-full bg-zinc-100 dark:bg-zinc-800">
                  <div
                    className={`h-2 rounded-full ${over ? "bg-red-500" : "bg-zinc-900 dark:bg-zinc-100"}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function RecentReceipts() {
  const { data } = useSWR<{ receipts: ReceiptSummary[] }>("/api/receipts?limit=5", fetcher);
  if (!data) return null;
  if (data.receipts.length === 0) return <p className="text-sm text-zinc-500">No receipts yet.</p>;
  return (
    <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
      {data.receipts.map((r) => (
        <li key={r.id}>
          <Link href={`/receipts/view/?id=${r.id}`} className="flex items-center justify-between py-3 text-sm hover:opacity-80">
            <span>
              <span className="font-medium">{r.merchant ?? "Receipt"}</span>
              <span className="ml-2 text-zinc-500">{formatDate(r.purchaseDate)}</span>
            </span>
            <span className="flex items-center gap-3">
              {r.status !== "PROCESSED" && <StatusBadge status={r.status} />}
              {formatCents(r.totalCents, r.currency)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function DashboardPage() {
  const [month, setMonth] = useState(currentMonth);
  return (
    <AppShell>
      <div className="grid gap-8 md:grid-cols-[1fr_320px]">
        <section className="rounded-xl border border-zinc-200 p-6 dark:border-zinc-800">
          <div className="mb-6 flex items-center justify-between">
            <h1 className="text-lg font-semibold">Budget</h1>
            <div className="flex items-center gap-2 text-sm">
              <button type="button" onClick={() => setMonth(shiftMonth(month, -1))} className="rounded px-2 py-1 hover:bg-zinc-100 dark:hover:bg-zinc-800" aria-label="Previous month">
                ←
              </button>
              <span className="w-36 text-center">{monthLabel(month)}</span>
              <button type="button" onClick={() => setMonth(shiftMonth(month, 1))} className="rounded px-2 py-1 hover:bg-zinc-100 dark:hover:bg-zinc-800" aria-label="Next month">
                →
              </button>
            </div>
          </div>
          <Summary month={month} />
        </section>
        <aside className="space-y-6">
          <ReceiptUploader />
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-semibold">Recent receipts</h2>
              <Link href="/receipts/" className="text-sm text-zinc-500 hover:underline">
                See all
              </Link>
            </div>
            <RecentReceipts />
          </section>
        </aside>
      </div>
    </AppShell>
  );
}
