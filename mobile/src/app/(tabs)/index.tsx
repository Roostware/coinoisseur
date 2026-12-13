import { router } from "expo-router";
import { useMemo, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import useSWR from "swr";
import type { MonthSummary, ReceiptSummary } from "../../../../shared/types";
import { formatCents, formatWhole, currentMonth, monthName } from "../../../../src/lib/format";
import { daysInMonth, firstName, greeting } from "../../../../src/lib/spend";
import { MonthStepper } from "@/components/MonthStepper";
import { pollWhileReading, ReceiptRow } from "@/components/ReceiptRow";
import { Button, Card, ErrorText, Meter, Muted, Title } from "@/components/ui";
import { useUser } from "@/lib/session";
import { colors } from "@/theme";

export default function Dashboard() {
  const user = useUser();
  const thisMonth = currentMonth();
  const [month, setMonth] = useState(thisMonth);
  const summary = useSWR<{ summary: MonthSummary }>(`/api/summary?month=${month}`);
  const recent = useSWR<{ receipts: ReceiptSummary[] }>("/api/receipts?limit=6", { refreshInterval: pollWhileReading });
  const [refreshing, setRefreshing] = useState(false);

  // When receipts finish being read, the totals change: refresh them once nothing is pending.
  const reading = recent.data?.receipts.some((r) => r.status === "PENDING" || r.status === "PROCESSING") ?? false;
  const [wasReading, setWasReading] = useState(false);
  if (reading !== wasReading) {
    setWasReading(reading);
    if (wasReading && !reading) void summary.mutate();
  }

  const s = summary.data?.summary;
  const limits = useMemo(() => s?.categories.filter((c) => c.monthlyLimitCents) ?? [], [s]);
  const budget = limits.reduce((sum, c) => sum + c.monthlyLimitCents!, 0);
  const isCurrent = month === thisMonth;
  const day = new Date().getDate();
  const projected = s && isCurrent && day >= 3 && s.totalSpentCents > 0 ? Math.round((s.totalSpentCents / day) * daysInMonth(month)) : null;
  const rows = s?.categories.filter((c) => c.spentCents > 0 || c.monthlyLimitCents) ?? [];
  const name = firstName(user.name, user.email);

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, gap: 16 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={colors.gold}
          onRefresh={async () => {
            setRefreshing(true);
            await Promise.all([summary.mutate(), recent.mutate()]);
            setRefreshing(false);
          }}
        />
      }
    >
      <View>
        <Text style={{ color: colors.ink, fontSize: 24, fontWeight: "600" }}>
          {greeting()}
          {name ? `, ${name}` : ""}
        </Text>
        <Muted>{isCurrent ? `Here's how ${monthName(month)} is taking shape.` : "A look back."}</Muted>
      </View>

      <MonthStepper month={month} onChange={setMonth} />

      <Card style={{ gap: 12 }}>
        {summary.error ? (
          <ErrorText>{summary.error.message}</ErrorText>
        ) : !s ? (
          <Muted>Loading…</Muted>
        ) : (
          <>
            <Text style={{ color: colors.muted, fontSize: 13 }}>Spent in {monthName(month)}</Text>
            <Text style={{ color: colors.ink, fontSize: 40, fontWeight: "700", fontVariant: ["tabular-nums"] }}>{formatCents(s.totalSpentCents)}</Text>
            {budget > 0 && (
              <>
                <Meter fraction={s.totalSpentCents / budget} over={s.totalSpentCents > budget} />
                <Muted>
                  {s.totalSpentCents > budget
                    ? `${formatWhole(s.totalSpentCents - budget)} over your ${formatWhole(budget)} budget`
                    : `${formatWhole(budget - s.totalSpentCents)} left of your ${formatWhole(budget)} budget`}
                </Muted>
              </>
            )}
            {projected !== null && <Muted>On pace for about {formatWhole(projected)} this month.</Muted>}
          </>
        )}
      </Card>

      <Card style={{ gap: 14 }}>
        <Title>By category</Title>
        {s && rows.length === 0 && <Muted>No spending recorded this month yet.</Muted>}
        {rows.map((c) => {
          const limit = c.monthlyLimitCents;
          const over = limit !== null && c.spentCents > limit;
          return (
            <View key={c.categoryId ?? "none"} style={{ gap: 6 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.color }} />
                  <Text numberOfLines={1} style={{ color: colors.ink, fontSize: 15 }}>{c.name}</Text>
                </View>
                <Text style={{ color: over ? colors.danger : colors.inkSecondary, fontSize: 14, fontVariant: ["tabular-nums"] }}>
                  {formatCents(c.spentCents)}
                  {limit !== null ? ` of ${formatCents(limit)}` : ""}
                </Text>
              </View>
              {limit !== null && <Meter fraction={c.spentCents / limit} color={c.color} over={over} />}
            </View>
          );
        })}
      </Card>

      <Card>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Title>Recent receipts</Title>
          <Text onPress={() => router.navigate("/receipts")} style={{ color: colors.gold, fontSize: 14 }}>See all</Text>
        </View>
        {recent.data?.receipts.length === 0 && <Muted>No receipts yet. Scan your first one!</Muted>}
        {recent.data?.receipts.map((r) => <ReceiptRow key={r.id} receipt={r} />)}
      </Card>

      <Button label="Scan a receipt" onPress={() => router.navigate("/scan")} />
    </ScrollView>
  );
}
