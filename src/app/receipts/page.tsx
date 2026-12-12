"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import type { Category, ReceiptStatus, ReceiptSummary } from "../../../shared/types";
import { AppShell } from "@/components/AppShell";
import { ReceiptRows } from "@/components/dashboard/ReceiptRows";
import { UploadZone } from "@/components/ReceiptUploader";
import { ChevronLeftIcon, ChevronRightIcon, SearchIcon } from "@/components/landing/Icons";
import { fetcher } from "@/lib/api";
import { currentMonth, formatCents, monthLabel, shiftMonth } from "@/lib/format";

export default function ReceiptsPage() {
  const thisMonth = currentMonth();
  // "" means all time (the latest receipts across every month).
  const [month, setMonth] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [status, setStatus] = useState<"all" | ReceiptStatus>("all");
  const key = `/api/receipts?limit=200${month ? `&month=${month}` : ""}`;
  const { data, error } = useSWR<{ receipts: ReceiptSummary[] }>(key, fetcher, {
    // Keep refreshing while any receipt is still being read.
    refreshInterval: (latest) =>
      latest?.receipts.some((r) => r.status === "PENDING" || r.status === "PROCESSING") ? 3000 : 0,
  });
  const { data: cats } = useSWR<{ categories: Category[] }>("/api/categories", fetcher);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.receipts ?? []).filter((r) => {
      if (q && !(r.merchant ?? "receipt").toLowerCase().includes(q)) return false;
      if (category !== null && (r.categoryId ?? "none") !== category) return false;
      if (status !== "all" && r.status !== status) return false;
      return true;
    });
  }, [data, query, category, status]);
  const total = shown.reduce((s, r) => s + (r.totalCents ?? 0), 0);
  const filtering = query !== "" || category !== null || status !== "all" || month !== "";

  return (
    <AppShell>
      <div className="grid gap-6 lg:grid-cols-[1fr_340px] lg:gap-8">
        <section className="min-w-0">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold leading-8 tracking-[-0.01em]">Receipts</h1>
              <p className="mt-1 text-sm leading-5 text-mg-muted">
                {data ? `${shown.length} ${shown.length === 1 ? "receipt" : "receipts"} · ${formatCents(total)}` : "Loading…"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" className="mg-chip mg-focus" aria-pressed={month === ""} onClick={() => setMonth("")}>
                All time
              </button>
              <div className="flex items-center rounded-mg-md bg-mg-bg p-[3px]" role="group" aria-label="Month">
                <button
                  type="button"
                  className="mg-icon-btn min-h-[38px]! min-w-[38px]!"
                  onClick={() => setMonth(shiftMonth(month || thisMonth, month ? -1 : 0))}
                  aria-label="Previous month"
                >
                  <ChevronLeftIcon size={18} />
                </button>
                <span
                  className={`min-w-[132px] text-center text-sm font-medium leading-5 ${month ? "text-mg-ink" : "text-mg-label"}`}
                  aria-live="polite"
                >
                  {month ? monthLabel(month) : "Pick a month"}
                </span>
                <button
                  type="button"
                  className="mg-icon-btn min-h-[38px]! min-w-[38px]! disabled:opacity-35"
                  disabled={month === "" || month >= thisMonth}
                  onClick={() => setMonth(shiftMonth(month, 1))}
                  aria-label="Next month"
                >
                  <ChevronRightIcon size={18} />
                </button>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="relative block flex-1">
              <span className="sr-only">Search merchants</span>
              <SearchIcon size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mg-label" />
              <input
                type="search"
                placeholder="Search merchants"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="mg-input pl-9"
              />
            </label>
            <div className="mg-seg self-start" role="group" aria-label="Status">
              {(
                [
                  ["all", "All"],
                  ["PROCESSED", "Ready"],
                  ["FAILED", "Needs review"],
                ] as const
              ).map(([value, label]) => (
                <button key={value} type="button" aria-pressed={status === value} onClick={() => setStatus(value)}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          {cats && (
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Category">
              {cats.categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className="mg-chip"
                  aria-pressed={category === c.id}
                  onClick={() => setCategory(category === c.id ? null : c.id)}
                >
                  <span className="size-2 rounded-full" style={{ backgroundColor: c.color }} aria-hidden="true" />
                  {c.name}
                </button>
              ))}
              <button type="button" className="mg-chip" aria-pressed={category === "none"} onClick={() => setCategory(category === "none" ? null : "none")}>
                <span className="size-2 rounded-full border border-mg-control" aria-hidden="true" />
                Uncategorized
              </button>
            </div>
          )}

          {error && (
            <p role="alert" className="mt-6 text-sm text-mg-ink-2">
              <span className="mr-2 inline-block size-2 rounded-full bg-mg-danger align-baseline" aria-hidden="true" />
              {error.message}
            </p>
          )}

          <div className="mg-card mt-6 p-2 sm:p-3">
            {!data && !error && (
              <div className="space-y-2 p-2">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="mg-skeleton h-14 w-full" />
                ))}
              </div>
            )}
            {data && shown.length === 0 && (
              <p className="px-4 py-10 text-center text-sm leading-5 text-mg-muted">
                {filtering ? "No receipts match these filters." : "No receipts yet. Scan one to get started."}
              </p>
            )}
            {shown.length > 0 && <ReceiptRows receipts={shown} categories={cats?.categories} showBadge="always" />}
          </div>
        </section>
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="mg-card">
            <UploadZone />
          </div>
        </aside>
      </div>
    </AppShell>
  );
}
