"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import useSWR from "swr";
import type { Category, MonthSummary, ReceiptSummary } from "../../../shared/types";
import { AppShell } from "@/components/AppShell";
import { UploadZone } from "@/components/ReceiptUploader";
import { BudgetMeters } from "@/components/dashboard/BudgetMeters";
import { CategoryRing } from "@/components/dashboard/CategoryRing";
import { HeroCard } from "@/components/dashboard/HeroCard";
import { ReceiptRows } from "@/components/dashboard/ReceiptRows";
import { SpendHeatmap } from "@/components/dashboard/SpendHeatmap";
import { SpendTimeline } from "@/components/dashboard/SpendTimeline";
import { StatTile } from "@/components/dashboard/StatTile";
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon, CloseIcon, CoinIcon, GaugeIcon, ReceiptIcon, SparkIcon } from "@/components/landing/Icons";
import { fetcher } from "@/lib/api";
import { currentMonth, formatDate, formatDayShort, formatWhole, monthLabel, monthName, shiftMonth } from "@/lib/format";
import { useMe } from "@/lib/hooks";
import { dailyCounts, dailyTotals, daysInMonth, firstName, greeting, isSpend, matches } from "@/lib/spend";

const RECEIPT_LIMIT = 200;

function Card({ title, hint, action, className = "", children }: { title: string; hint?: string; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={`mg-card min-w-0 ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold leading-6 text-mg-ink">{title}</h2>
          {hint && <p className="mt-0.5 text-[13px] leading-[18px] text-mg-muted">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`mg-skeleton ${className}`} aria-hidden="true" />;
}

export default function DashboardPage() {
  return (
    <AppShell wide>
      <Dashboard />
    </AppShell>
  );
}

function Dashboard() {
  const { user } = useMe();
  const thisMonth = currentMonth();
  const [month, setMonth] = useState(thisMonth);
  const [category, setCategory] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const isCurrent = month === thisMonth;
  const prevMonth = shiftMonth(month, -1);

  const summaryRes = useSWR<{ summary: MonthSummary }>(`/api/summary?month=${month}`, fetcher);
  const catsRes = useSWR<{ categories: Category[] }>("/api/categories", fetcher);
  const monthRx = useSWR<{ receipts: ReceiptSummary[] }>(`/api/receipts?limit=${RECEIPT_LIMIT}&month=${month}`, fetcher);
  const prevRx = useSWR<{ receipts: ReceiptSummary[] }>(`/api/receipts?limit=${RECEIPT_LIMIT}&month=${prevMonth}`, fetcher);
  const recentRx = useSWR<{ receipts: ReceiptSummary[] }>(`/api/receipts?limit=${RECEIPT_LIMIT}`, fetcher, {
    // Keep refreshing while any receipt is still being read.
    refreshInterval: (latest) =>
      latest?.receipts.some((r) => r.status === "PENDING" || r.status === "PROCESSING") ? 3000 : 0,
  });

  // When a receipt finishes processing, refresh the numbers that depend on it.
  const pending = recentRx.data?.receipts.filter((r) => r.status === "PENDING" || r.status === "PROCESSING").length ?? 0;
  const lastPending = useRef(0);
  const { mutate: refreshSummary } = summaryRes;
  const { mutate: refreshMonth } = monthRx;
  useEffect(() => {
    if (lastPending.current > 0 && pending === 0) {
      void refreshSummary();
      void refreshMonth();
    }
    lastPending.current = pending;
  }, [pending, refreshSummary, refreshMonth]);

  const summary = summaryRes.data?.summary;
  const cats = catsRes.data?.categories;
  const monthReceipts = useMemo(() => monthRx.data?.receipts ?? [], [monthRx.data]);
  const prevReceipts = useMemo(() => prevRx.data?.receipts ?? [], [prevRx.data]);
  const recent = useMemo(() => recentRx.data?.receipts ?? [], [recentRx.data]);

  function changeMonth(next: string) {
    setMonth(next);
    if (day && !day.startsWith(next)) setDay(null);
  }
  function jumpToDay(date: string | null) {
    if (date === null || date === day) {
      setDay(null);
      return;
    }
    setMonth(date.slice(0, 7));
    setDay(date);
  }

  const n = daysInMonth(month);
  const today = new Date();
  const todayIndex = isCurrent ? today.getDate() - 1 : null;
  const dayOfMonth = todayIndex !== null ? todayIndex + 1 : null;
  const future = month > thisMonth;

  const filterCat = summary?.categories.find((c) => (c.categoryId ?? "none") === category) ?? null;
  const daily = useMemo(() => dailyTotals(monthReceipts, month, category), [monthReceipts, month, category]);
  const counts = useMemo(() => dailyCounts(monthReceipts, month, category), [monthReceipts, month, category]);
  const prevDaily = useMemo(() => dailyTotals(prevReceipts, prevMonth, category), [prevReceipts, prevMonth, category]);

  const totalCents = summary ? (category ? (filterCat?.spentCents ?? 0) : summary.totalSpentCents) : 0;
  const limits = summary?.categories.filter((c) => c.monthlyLimitCents) ?? [];
  const budgetCents = category
    ? (filterCat?.monthlyLimitCents ?? null)
    : limits.length > 0
      ? limits.reduce((s, c) => s + c.monthlyLimitCents!, 0)
      : null;
  const budgetLabel = category ? `${filterCat?.name ?? "Category"} budget` : "Budget";

  const prevCents = prevRx.data
    ? prevDaily.slice(0, dayOfMonth ?? prevDaily.length).reduce((s, v) => s + v, 0)
    : null;
  const projectedCents = dayOfMonth !== null && dayOfMonth >= 3 && totalCents > 0 ? Math.round((totalCents / dayOfMonth) * n) : null;

  // Stat tiles describe the month (and category filter), not a single day.
  const spendRx = useMemo(() => monthReceipts.filter((r) => isSpend(r) && r.purchaseDate.startsWith(month) && matches(r, category, null)), [monthReceipts, month, category]);
  const largest = useMemo(() => spendRx.reduce<ReceiptSummary | null>((best, r) => (!best || (r.totalCents ?? 0) > (best.totalCents ?? 0) ? r : best), null), [spendRx]);
  const topMerchant = useMemo(() => {
    const by = new Map<string, { name: string; cents: number; visits: number }>();
    for (const r of spendRx) {
      const key = (r.merchant ?? "Unknown").trim().toLowerCase();
      const cur = by.get(key) ?? { name: r.merchant ?? "Unknown", cents: 0, visits: 0 };
      cur.cents += r.totalCents ?? 0;
      cur.visits += 1;
      by.set(key, cur);
    }
    return [...by.values()].sort((a, b) => b.cents - a.cents)[0] ?? null;
  }, [spendRx]);
  const elapsed = dayOfMonth ?? (future ? 0 : n);
  const avgPerDay = elapsed > 0 ? Math.round(totalCents / elapsed) : 0;
  const prevAvg = prevDaily.length > 0 && prevRx.data ? Math.round(prevDaily.reduce((s, v) => s + v, 0) / prevDaily.length) : null;
  const daysWithSpend = new Set(spendRx.map((r) => r.purchaseDate)).size;

  // Receipt list: the newest uploads (including ones still being read), or what the filters leave.
  const filtered = category !== null || day !== null || !isCurrent;
  const listSource = filtered ? monthReceipts.filter((r) => matches(r, category, day)) : recent;
  const listed = listSource.slice(0, 6);
  const listTitle = day ? formatDayShort(day) : filtered ? monthLabel(month) : "Recent receipts";

  const loading = !summary || !catsRes.data;
  // The newest-receipts request is the one that tells us whether the account is empty. Until it
  // answers, render nothing below the header, so neither layout flashes before the other.
  const knowsIfEmpty = recentRx.data !== undefined || recentRx.error !== undefined;
  const everything = recentRx.data !== undefined && recent.length === 0;

  const name = firstName(user?.name ?? null, user?.email ?? null);

  return (
    <div>
      {/* Header: greeting, month switcher */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="mg-rise">
          <h1 className="text-[24px] font-semibold leading-8 tracking-[-0.01em] text-mg-ink sm:text-[28px] sm:leading-9">
            {greeting()}
            {name ? `, ${name}` : ""}
          </h1>
          <p className="mt-1 text-sm leading-5 text-mg-muted">
            {isCurrent
              ? `Here's how ${monthName(month)} is taking shape.`
              : future
                ? `${monthLabel(month)} hasn't started yet.`
                : `A look back at ${monthLabel(month)}.`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!isCurrent && (
            <button type="button" onClick={() => changeMonth(thisMonth)} className="mg-chip mg-focus">
              <CalendarIcon size={14} />
              This month
            </button>
          )}
          <div className="flex items-center rounded-mg-md bg-mg-bg p-[3px]" role="group" aria-label="Month">
            <button type="button" className="mg-icon-btn min-h-[38px]! min-w-[38px]!" onClick={() => changeMonth(shiftMonth(month, -1))} aria-label="Previous month">
              <ChevronLeftIcon size={18} />
            </button>
            <span className="min-w-[132px] text-center text-sm font-medium leading-5 text-mg-ink" aria-live="polite">
              {monthLabel(month)}
            </span>
            <button
              type="button"
              className="mg-icon-btn min-h-[38px]! min-w-[38px]! disabled:opacity-35"
              disabled={isCurrent || future}
              onClick={() => changeMonth(shiftMonth(month, 1))}
              aria-label="Next month"
            >
              <ChevronRightIcon size={18} />
            </button>
          </div>
        </div>
      </div>

      {/* Active filters */}
      {(category !== null || day !== null) && (
        <div className="mg-rise mt-4 flex flex-wrap items-center gap-2" role="status">
          <span className="text-[13px] leading-[18px] text-mg-muted">Filtered to</span>
          {category !== null && (
            <button type="button" className="mg-chip mg-focus" data-selected="true" onClick={() => setCategory(null)} aria-label={`Remove ${filterCat?.name ?? "category"} filter`}>
              <span className="size-2 rounded-full" style={{ backgroundColor: filterCat?.color ?? "var(--mg-ink-muted)" }} aria-hidden="true" />
              {filterCat?.name ?? "Category"}
              <CloseIcon size={12} />
            </button>
          )}
          {day !== null && (
            <button type="button" className="mg-chip mg-focus" data-selected="true" onClick={() => setDay(null)} aria-label={`Remove ${formatDate(day)} filter`}>
              <CalendarIcon size={12} />
              {formatDayShort(day)}
              <CloseIcon size={12} />
            </button>
          )}
          {category !== null && day !== null && (
            <button type="button" className="mg-btn mg-btn-quiet min-h-[32px]! px-2! text-[13px]" onClick={() => { setCategory(null); setDay(null); }}>
              Clear all
            </button>
          )}
        </div>
      )}

      {summaryRes.error && (
        <p role="alert" className="mt-6 text-sm text-mg-ink-2">
          <span className="mr-2 inline-block size-2 rounded-full bg-mg-danger align-baseline" aria-hidden="true" />
          {summaryRes.error.message}
        </p>
      )}

      {!knowsIfEmpty ? (
        <div className="min-h-[70vh]" aria-hidden="true" />
      ) : everything ? (
        <Welcome />
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:gap-6 md:grid-cols-2 lg:grid-cols-12">
          {/* Hero + timeline */}
          <div className="mg-rise min-w-0 md:col-span-2 lg:col-span-4" style={{ "--mg-delay": "60ms" } as React.CSSProperties}>
            {loading ? (
              <div className="mg-card h-full min-h-[300px] space-y-4">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-14 w-48" />
                <Skeleton className="h-3 w-full" />
              </div>
            ) : (
              <HeroCard
                monthName={category && filterCat ? `${monthName(month)} · ${filterCat.name}` : monthName(month)}
                totalCents={totalCents}
                budgetCents={budgetCents}
                prevCents={prevCents}
                dayOfMonth={dayOfMonth}
                daysInMonth={n}
                projectedCents={projectedCents}
                recentDaily={daily.slice(Math.max(0, (dayOfMonth ?? n) - 14), dayOfMonth ?? n)}
              />
            )}
          </div>
          <Card
            title="Spending over time"
            hint="Hover, drag or use the arrow keys to inspect a day. Select a day to filter."
            className="mg-rise md:col-span-2 lg:col-span-8"
          >
            {monthRx.data ? (
              <SpendTimeline
                month={month}
                daily={daily}
                counts={counts}
                prevDaily={prevDaily}
                budgetCents={budgetCents}
                budgetLabel={budgetLabel}
                todayIndex={todayIndex}
                selectedDay={day}
                onSelectDay={setDay}
              />
            ) : (
              <Skeleton className="h-[340px] w-full" />
            )}
          </Card>

          {/* Stat tiles */}
          <div className="mg-rise grid grid-cols-2 gap-4 sm:gap-6 md:col-span-2 lg:col-span-12 lg:grid-cols-4" style={{ "--mg-delay": "120ms" } as React.CSSProperties}>
            <StatTile
              icon={<CoinIcon size={16} />}
              label="Average per day"
              value={loading ? "–" : formatWhole(avgPerDay)}
              note={prevAvg === null ? `Across ${elapsed} days` : `${formatWhole(prevAvg)} a day last month`}
            />
            <StatTile
              icon={<ReceiptIcon size={16} />}
              label="Receipts"
              value={monthRx.data ? spendRx.length : "–"}
              note={pending > 0 ? `${pending} still being read` : daysWithSpend > 0 ? `On ${daysWithSpend} ${daysWithSpend === 1 ? "day" : "days"}` : "None yet"}
            />
            <StatTile
              icon={<SparkIcon size={16} />}
              label="Largest purchase"
              value={largest?.totalCents ? formatWhole(largest.totalCents) : "–"}
              note={largest ? `${largest.merchant ?? "Receipt"} · ${formatDayShort(largest.purchaseDate!)}` : "Nothing yet"}
            />
            {budgetCents !== null && !loading ? (
              <StatTile
                icon={<GaugeIcon size={16} />}
                label={isCurrent ? "Safe to spend per day" : "Left in budget"}
                value={
                  isCurrent
                    ? formatWhole(Math.max(0, Math.round((budgetCents - totalCents) / (n - (dayOfMonth ?? 1) + 1))))
                    : formatWhole(Math.max(0, budgetCents - totalCents))
                }
                note={
                  totalCents > budgetCents
                    ? `${formatWhole(totalCents - budgetCents)} over budget`
                    : isCurrent
                      ? `${n - (dayOfMonth ?? 1) + 1} days to go`
                      : `${Math.round((totalCents / budgetCents) * 100)}% of budget used`
                }
              />
            ) : (
              <StatTile
                icon={<GaugeIcon size={16} />}
                label="Top merchant"
                value={topMerchant ? formatWhole(topMerchant.cents) : "–"}
                note={topMerchant ? `${topMerchant.name} · ${topMerchant.visits} ${topMerchant.visits === 1 ? "visit" : "visits"}` : "Nothing yet"}
              />
            )}
          </div>

          {/* Breakdown row */}
          <Card
            title="Where it went"
            hint="Select a category to filter."
            className="mg-rise lg:col-span-4"
          >
            {summary ? (
              <CategoryRing categories={summary.categories} totalCents={summary.totalSpentCents} selected={category} onSelect={setCategory} />
            ) : (
              <Skeleton className="mx-auto size-[220px] rounded-full" />
            )}
          </Card>
          <Card
            title="Budgets"
            hint={isCurrent ? "How each category is tracking." : monthLabel(month)}
            action={
              <Link href="/budgets/" className="mg-focus rounded-mg-xs text-[13px] leading-[18px] text-mg-ink-2 underline underline-offset-2">
                Edit
              </Link>
            }
            className="mg-rise lg:col-span-4"
          >
            {summary ? (
              <BudgetMeters
                categories={summary.categories}
                selected={category}
                onSelect={setCategory}
                paceFraction={dayOfMonth !== null ? dayOfMonth / n : null}
              />
            ) : (
              <div className="space-y-5">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            )}
          </Card>
          <Card
            title={listTitle}
            hint={
              filtered
                ? `${listSource.length} ${listSource.length === 1 ? "receipt" : "receipts"}${category ? ` in ${filterCat?.name ?? "this category"}` : ""}`
                : "Newest first."
            }
            action={
              <Link href="/receipts/" className="mg-focus rounded-mg-xs text-[13px] leading-[18px] text-mg-ink-2 underline underline-offset-2">
                See all
              </Link>
            }
            className="mg-rise md:col-span-2 lg:col-span-4"
          >
            {!filtered && <div className="mb-3"><UploadZone compact /></div>}
            {recentRx.data || monthRx.data ? (
              listed.length > 0 ? (
                <ReceiptRows receipts={listed} categories={cats} />
              ) : (
                <p className="py-4 text-sm leading-5 text-mg-muted">
                  {filtered ? "No receipts match these filters." : "No receipts yet."}
                </p>
              )
            ) : (
              <div className="space-y-3">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            )}
          </Card>

          <Card
            title="Spending days"
            hint="Darker means a bigger day. Select one to jump to it."
            className="mg-rise md:col-span-2 lg:col-span-12"
          >
            {recentRx.data ? (
              <SpendHeatmap
                receipts={recent}
                truncated={recent.length >= RECEIPT_LIMIT}
                category={category}
                selectedDay={day}
                onSelectDay={jumpToDay}
              />
            ) : (
              <Skeleton className="h-[140px] w-full" />
            )}
          </Card>
        </div>
      )}
    </div>
  );
}

function Welcome() {
  const steps = [
    { title: "Snap", body: "Take a photo of a receipt, or upload one you already have." },
    { title: "Confirm", body: "Check what we read and fix anything that looks off." },
    { title: "Follow", body: "Watch the month take shape against your budgets." },
  ];
  return (
    <div className="mt-8 grid items-center gap-8 lg:grid-cols-[1fr_minmax(0,460px)] lg:gap-16">
      <div className="mg-rise">
        <p className="mg-eyebrow">Getting started</p>
        <h2 className="mt-2 text-[28px] font-semibold leading-9 tracking-[-0.01em] text-mg-ink sm:text-[40px] sm:leading-[48px]">
          Scan your first receipt
        </h2>
        <p className="mt-3 max-w-[480px] text-base leading-7 text-mg-ink-2">
          Your dashboard fills in as receipts come in: a running total, a category breakdown, budget meters and a map of
          your spending days.
        </p>
        <ol className="mt-8 grid gap-6 sm:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.title} className="relative border-t border-mg-border-strong pt-4">
              <span className="absolute -top-px left-0 h-px w-10 bg-mg-gold" aria-hidden="true" />
              <p className="mg-eyebrow">Step {i + 1}</p>
              <h3 className="mt-1 text-lg font-semibold leading-7">{s.title}</h3>
              <p className="mt-1 text-sm leading-5 text-mg-ink-2">{s.body}</p>
            </li>
          ))}
        </ol>
      </div>
      <div className="mg-card mg-rise" style={{ "--mg-delay": "120ms" } as React.CSSProperties}>
        <UploadZone />
      </div>
    </div>
  );
}
