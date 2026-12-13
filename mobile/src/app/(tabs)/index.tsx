import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import useSWR from "swr";
import type { Category, MonthSummary, ReceiptSummary } from "../../../../shared/types";
import { currentMonth, formatDate, formatDayShort, formatWhole, monthLabel, monthName, shiftMonth } from "../../../../src/lib/format";
import { dailyCounts, dailyTotals, daysInMonth, firstName, greeting, isSpend, matches } from "../../../../src/lib/spend";
import { MonthStepper } from "@/components/MonthStepper";
import { UploadZone } from "@/components/UploadZone";
import { BudgetMeters } from "@/components/dashboard/BudgetMeters";
import { CategoryRing } from "@/components/dashboard/CategoryRing";
import { HeroCard } from "@/components/dashboard/HeroCard";
import { ReceiptRows } from "@/components/dashboard/ReceiptRows";
import { SpendHeatmap } from "@/components/dashboard/SpendHeatmap";
import { SpendTimeline } from "@/components/dashboard/SpendTimeline";
import { StatTile } from "@/components/dashboard/StatTile";
import { Backdrop, Button, Card, Chip, Eyebrow, Skeleton, Text } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { useUser } from "@/lib/session";
import { colors } from "@/theme";

const RECEIPT_LIMIT = 200;
const busyStatus = (r: ReceiptSummary) => r.status === "PENDING" || r.status === "PROCESSING";
const poll = (latest?: { receipts: ReceiptSummary[] }) => (latest?.receipts.some(busyStatus) ? 3000 : 0);

function SectionLink({ label, to }: { label: string; to: "/receipts" | "/budgets" }) {
  return (
    <Text onPress={() => router.navigate(to)} style={{ fontSize: 13, lineHeight: 18, color: colors.inkSecondary, textDecorationLine: "underline" }}>
      {label}
    </Text>
  );
}

export default function Dashboard() {
  const user = useUser();
  const thisMonth = currentMonth();
  const [month, setMonth] = useState(thisMonth);
  const [category, setCategory] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [scrubbing, setScrubbing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const isCurrent = month === thisMonth;
  const prevMonth = shiftMonth(month, -1);

  const summaryRes = useSWR<{ summary: MonthSummary }>(`/api/summary?month=${month}`);
  const catsRes = useSWR<{ categories: Category[] }>("/api/categories");
  const monthRx = useSWR<{ receipts: ReceiptSummary[] }>(`/api/receipts?limit=${RECEIPT_LIMIT}&month=${month}`);
  const prevRx = useSWR<{ receipts: ReceiptSummary[] }>(`/api/receipts?limit=${RECEIPT_LIMIT}&month=${prevMonth}`);
  const recentRx = useSWR<{ receipts: ReceiptSummary[] }>(`/api/receipts?limit=${RECEIPT_LIMIT}`, { refreshInterval: poll });

  // When a receipt finishes being read, refresh the numbers that depend on it.
  const pending = recentRx.data?.receipts.filter(busyStatus).length ?? 0;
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
  const todayIndex = isCurrent ? new Date().getDate() - 1 : null;
  const dayOfMonth = todayIndex !== null ? todayIndex + 1 : null;
  const future = month > thisMonth;
  const filterCat = summary?.categories.find((c) => (c.categoryId ?? "none") === category) ?? null;
  const daily = useMemo(() => dailyTotals(monthReceipts, month, category), [monthReceipts, month, category]);
  const counts = useMemo(() => dailyCounts(monthReceipts, month, category), [monthReceipts, month, category]);
  const prevDaily = useMemo(() => dailyTotals(prevReceipts, prevMonth, category), [prevReceipts, prevMonth, category]);

  const totalCents = summary ? (category ? (filterCat?.spentCents ?? 0) : summary.totalSpentCents) : 0;
  const limits = summary?.categories.filter((c) => c.monthlyLimitCents) ?? [];
  const budgetCents = category ? (filterCat?.monthlyLimitCents ?? null) : limits.length > 0 ? limits.reduce((s, c) => s + c.monthlyLimitCents!, 0) : null;
  const budgetLabel = category ? `${filterCat?.name ?? "Category"} budget` : "Budget";
  const prevCents = prevRx.data ? prevDaily.slice(0, dayOfMonth ?? prevDaily.length).reduce((s, v) => s + v, 0) : null;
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

  const filtered = category !== null || day !== null || !isCurrent;
  const listSource = filtered ? monthReceipts.filter((r) => matches(r, category, day)) : recent;
  const listed = listSource.slice(0, 6);
  const listTitle = day ? formatDayShort(day) : filtered ? monthLabel(month) : "Recent receipts";
  const loading = !summary || !catsRes.data;
  const knowsIfEmpty = recentRx.data !== undefined || recentRx.error !== undefined;
  const everything = recentRx.data !== undefined && recent.length === 0;
  const name = firstName(user.name, user.email);
  const error = summaryRes.error ?? recentRx.error;

  return (
    <Backdrop>
      <ScrollView
        scrollEnabled={!scrubbing}
        contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 16 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.gold}
            colors={[colors.gold]}
            progressBackgroundColor={colors.surface}
            onRefresh={async () => {
              setRefreshing(true);
              await Promise.all([summaryRes.mutate(), catsRes.mutate(), monthRx.mutate(), prevRx.mutate(), recentRx.mutate()]);
              setRefreshing(false);
            }}
          />
        }
      >
        <View style={{ gap: 4 }}>
          <Text style={{ fontSize: 24, lineHeight: 32, fontWeight: "600", letterSpacing: -0.24 }}>
            {greeting()}
            {name ? `, ${name}` : ""}
          </Text>
          <Text style={{ fontSize: 14, lineHeight: 20, color: colors.muted }}>
            {isCurrent ? `Here's how ${monthName(month)} is taking shape.` : future ? `${monthLabel(month)} hasn't started yet.` : `A look back at ${monthLabel(month)}.`}
          </Text>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
          <MonthStepper month={month} onChange={changeMonth} />
          {!isCurrent && <Chip label="This month" icon="calendar-outline" onPress={() => changeMonth(thisMonth)} />}
        </View>

        {(category !== null || day !== null) && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <Text style={{ fontSize: 13, lineHeight: 18, color: colors.muted }}>Filtered to</Text>
            {category !== null && <Chip selected color={filterCat?.color ?? colors.muted} label={`${filterCat?.name ?? "Category"}  ✕`} onPress={() => setCategory(null)} />}
            {day !== null && <Chip selected icon="calendar-outline" label={`${formatDayShort(day)}  ✕`} onPress={() => setDay(null)} />}
            {category !== null && day !== null && (
              <Text onPress={() => { setCategory(null); setDay(null); }} style={{ fontSize: 13, color: colors.inkSecondary, paddingHorizontal: 8 }}>
                Clear all
              </Text>
            )}
          </View>
        )}

        {error && (
          <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.danger }} />
            <Text style={{ flex: 1, fontSize: 14, color: colors.inkSecondary }}>{errorMessage(error)}</Text>
          </View>
        )}

        {!knowsIfEmpty ? (
          <View style={{ gap: 16 }}>
            <Skeleton height={300} />
            <Skeleton height={260} />
          </View>
        ) : everything ? (
          <Welcome />
        ) : (
          <>
            {loading ? (
              <Card>
                <View style={{ gap: 16 }}>
                  <Skeleton height={16} width="40%" />
                  <Skeleton height={56} width="60%" />
                  <Skeleton height={12} />
                </View>
              </Card>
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

            <Card title="Spending over time" hint="Touch or drag to inspect a day. Tap a day to filter.">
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
                  onScrubbing={setScrubbing}
                />
              ) : (
                <Skeleton height={300} />
              )}
            </Card>

            <View style={{ flexDirection: "row", gap: 12 }}>
              <StatTile
                icon={<Ionicons name="cash-outline" size={16} color={colors.gold} />}
                label="Average per day"
                value={loading ? "–" : formatWhole(avgPerDay)}
                note={prevAvg === null ? `Across ${elapsed} days` : `${formatWhole(prevAvg)} a day last month`}
              />
              <StatTile
                icon={<Ionicons name="receipt-outline" size={16} color={colors.gold} />}
                label="Receipts"
                value={monthRx.data ? spendRx.length : "–"}
                note={pending > 0 ? `${pending} still being read` : daysWithSpend > 0 ? `On ${daysWithSpend} ${daysWithSpend === 1 ? "day" : "days"}` : "None yet"}
              />
            </View>
            <View style={{ flexDirection: "row", gap: 12 }}>
              <StatTile
                icon={<Ionicons name="sparkles-outline" size={16} color={colors.gold} />}
                label="Largest purchase"
                value={largest?.totalCents ? formatWhole(largest.totalCents) : "–"}
                note={largest ? `${largest.merchant ?? "Receipt"} · ${formatDayShort(largest.purchaseDate!)}` : "Nothing yet"}
              />
              {budgetCents !== null && !loading ? (
                <StatTile
                  icon={<Ionicons name="speedometer-outline" size={16} color={colors.gold} />}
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
                  icon={<Ionicons name="speedometer-outline" size={16} color={colors.gold} />}
                  label="Top merchant"
                  value={topMerchant ? formatWhole(topMerchant.cents) : "–"}
                  note={topMerchant ? `${topMerchant.name} · ${topMerchant.visits} ${topMerchant.visits === 1 ? "visit" : "visits"}` : "Nothing yet"}
                />
              )}
            </View>

            <Card title="Where it went" hint="Select a category to filter.">
              {summary ? <CategoryRing categories={summary.categories} totalCents={summary.totalSpentCents} selected={category} onSelect={setCategory} /> : <Skeleton height={220} />}
            </Card>

            <Card title="Budgets" hint={isCurrent ? "How each category is tracking." : monthLabel(month)} action={<SectionLink label="Edit" to="/budgets" />}>
              {summary ? (
                <BudgetMeters categories={summary.categories} selected={category} onSelect={setCategory} paceFraction={dayOfMonth !== null ? dayOfMonth / n : null} />
              ) : (
                <View style={{ gap: 20 }}>
                  <Skeleton height={40} />
                  <Skeleton height={40} />
                </View>
              )}
            </Card>

            <Card
              title={listTitle}
              hint={filtered ? `${listSource.length} ${listSource.length === 1 ? "receipt" : "receipts"}${category ? ` in ${filterCat?.name ?? "this category"}` : ""}` : "Newest first."}
              action={<SectionLink label="See all" to="/receipts" />}
            >
              {!filtered && (
                <View style={{ marginBottom: 12 }}>
                  <UploadZone compact />
                </View>
              )}
              {recentRx.data || monthRx.data ? (
                listed.length > 0 ? (
                  <ReceiptRows receipts={listed} categories={cats} />
                ) : (
                  <Text style={{ paddingVertical: 16, fontSize: 14, lineHeight: 20, color: colors.muted }}>{filtered ? "No receipts match these filters." : "No receipts yet."}</Text>
                )
              ) : (
                <View style={{ gap: 12 }}>
                  <Skeleton height={48} />
                  <Skeleton height={48} />
                </View>
              )}
            </Card>

            <Card title="Spending days" hint="Darker means a bigger day. Tap one to jump to it.">
              {recentRx.data ? (
                <SpendHeatmap receipts={recent} truncated={recent.length >= RECEIPT_LIMIT} category={category} selectedDay={day} onSelectDay={jumpToDay} />
              ) : (
                <Skeleton height={140} />
              )}
            </Card>
            {day && <Text style={{ textAlign: "center", fontSize: 12, color: colors.muted }}>Showing {formatDate(day)}</Text>}
          </>
        )}
      </ScrollView>
    </Backdrop>
  );
}

function Welcome() {
  const steps = [
    { title: "Snap", body: "Take a photo of a receipt, or upload one you already have." },
    { title: "Confirm", body: "Check what we read and fix anything that looks off." },
    { title: "Follow", body: "Watch the month take shape against your budgets." },
  ];
  return (
    <View style={{ gap: 24, marginTop: 8 }}>
      <View>
        <Eyebrow>Getting started</Eyebrow>
        <Text style={{ marginTop: 8, fontSize: 28, lineHeight: 36, fontWeight: "600", letterSpacing: -0.3 }}>Scan your first receipt</Text>
        <Text style={{ marginTop: 12, fontSize: 16, lineHeight: 26, color: colors.inkSecondary }}>
          Your dashboard fills in as receipts come in: a running total, a category breakdown, budget meters and a map of your spending days.
        </Text>
      </View>
      <View style={{ gap: 20 }}>
        {steps.map((s, i) => (
          <View key={s.title} style={{ borderTopWidth: 1, borderTopColor: colors.borderStrong, paddingTop: 16 }}>
            <View style={{ position: "absolute", top: -1, left: 0, width: 40, height: 1, backgroundColor: colors.gold }} />
            <Eyebrow>{`Step ${i + 1}`}</Eyebrow>
            <Text style={{ marginTop: 4, fontSize: 18, lineHeight: 28, fontWeight: "600" }}>{s.title}</Text>
            <Text style={{ marginTop: 4, fontSize: 14, lineHeight: 20, color: colors.inkSecondary }}>{s.body}</Text>
          </View>
        ))}
      </View>
      <Card>
        <UploadZone />
      </Card>
      <Button label="Scan a receipt" icon="camera-outline" onPress={() => router.push("/scan")} />
    </View>
  );
}
