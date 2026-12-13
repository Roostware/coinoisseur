import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { Card, Meter, Text } from "@/components/ui";
import { formatCents, formatWhole } from "../../../../src/lib/format";
import { colors, radius } from "@/theme";

/** Eases a number toward `target` so the hero figure counts up instead of popping in. */
function useCountUp(target: number, durationMs = 900): number {
  const [value, setValue] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = Date.now();
    const origin = from.current;
    let raf = 0;
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / durationMs);
      const next = origin + (target - origin) * (1 - Math.pow(1 - t, 3));
      from.current = next;
      setValue(next);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs]);
  return value;
}

/**
 * The one hero number: what you have spent this month, how that compares with last month at the same
 * point, and (when budgets exist) a pace bar. The tick marks where an even pace would be today.
 */
export function HeroCard({
  monthName,
  totalCents,
  budgetCents,
  prevCents,
  dayOfMonth,
  daysInMonth,
  projectedCents,
  recentDaily,
}: {
  monthName: string;
  totalCents: number;
  budgetCents: number | null;
  /** Spending last month up to the same day (or the whole month, for past months). */
  prevCents: number | null;
  /** 1-based day of the month if this is the current month, otherwise null. */
  dayOfMonth: number | null;
  daysInMonth: number;
  projectedCents: number | null;
  recentDaily: number[];
}) {
  const shown = useCountUp(totalCents / 100);
  const delta = prevCents !== null && (prevCents > 0 || totalCents > 0) ? totalCents - prevCents : null;
  const ratio = budgetCents ? totalCents / budgetCents : null;
  const pace = dayOfMonth !== null ? dayOfMonth / daysInMonth : null;
  const over = budgetCents !== null && totalCents > budgetCents;
  const headingOver = !over && budgetCents !== null && projectedCents !== null && projectedCents > budgetCents;
  const daysLeft = dayOfMonth !== null ? daysInMonth - dayOfMonth : null;
  const peak = Math.max(...recentDaily, 0);

  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
        <Text style={{ fontSize: 13, lineHeight: 18, color: colors.muted }}>Spent in {monthName}</Text>
        {budgetCents !== null && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 4 }}>
            {over || headingOver ? (
              <Ionicons name="alert-circle-outline" size={14} color={colors.ink} />
            ) : (
              <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: colors.gold, alignItems: "center", justifyContent: "center" }}>
                <Ionicons name="checkmark" size={10} color={colors.onGold} />
              </View>
            )}
            <Text style={{ fontSize: 12, lineHeight: 16 }}>{over ? "Over budget" : headingOver ? "Heading over" : dayOfMonth === null ? "Within budget" : "On track"}</Text>
          </View>
        )}
      </View>
      <Text style={{ marginTop: 8, fontSize: 48, lineHeight: 56, fontWeight: "600", letterSpacing: -1 }}>{formatWhole(Math.round(shown * 100))}</Text>
      {delta !== null && (
        <View style={{ marginTop: 8, flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ width: 24, height: 24, borderRadius: radius.sm, backgroundColor: colors.hover, alignItems: "center", justifyContent: "center" }}>
            <Ionicons name={delta > 0 ? "trending-up" : "trending-down"} size={14} color={colors.ink} />
          </View>
          <Text style={{ flex: 1, fontSize: 13, lineHeight: 18, color: colors.inkSecondary }}>
            {Math.abs(delta) < 100
              ? "About the same as last month"
              : `${formatWhole(Math.abs(delta))} ${delta > 0 ? "more" : "less"} than last month${dayOfMonth !== null ? " so far" : ""}`}
          </Text>
        </View>
      )}
      {peak > 0 && (
        <View style={{ marginTop: 24 }} accessibilityLabel={`Daily spending over the last ${recentDaily.length} days`}>
          <View style={{ height: 64, flexDirection: "row", alignItems: "flex-end", gap: 4 }}>
            {recentDaily.map((v, i) => (
              <View key={i} style={{ flex: 1, minHeight: 3, height: `${Math.max(5, (v / peak) * 100)}%`, borderRadius: radius.xs, backgroundColor: v > 0 ? colors.heat[3] : colors.track }} />
            ))}
          </View>
          <Text style={{ marginTop: 8, fontSize: 12, lineHeight: 18, color: colors.muted }}>Last {recentDaily.length} days</Text>
        </View>
      )}
      <View style={{ marginTop: 28 }}>
        {budgetCents !== null && ratio !== null ? (
          <>
            <Meter fraction={ratio} over={over} height={12} pace={pace} />
            <View style={{ marginTop: 12, flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
              <Text style={{ fontSize: 13, lineHeight: 18, color: colors.inkSecondary }}>{Math.round(ratio * 100)}% of {formatWhole(budgetCents)}</Text>
              <Text style={{ fontSize: 13, lineHeight: 18, color: colors.muted }}>
                {over ? `${formatWhole(totalCents - budgetCents)} over` : `${formatWhole(budgetCents - totalCents)} left`}
              </Text>
            </View>
            {projectedCents !== null && (
              <Text style={{ marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border, fontSize: 13, lineHeight: 18, color: colors.muted }}>
                On pace for <Text style={{ color: colors.ink, fontSize: 13 }}>{formatWhole(projectedCents)}</Text> by the end of {monthName}
                {daysLeft !== null ? ` · ${daysLeft} ${daysLeft === 1 ? "day" : "days"} left` : ""}
              </Text>
            )}
          </>
        ) : (
          <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 16, gap: 8 }}>
            {projectedCents !== null && (
              <Text style={{ fontSize: 13, lineHeight: 18, color: colors.muted }}>
                On pace for <Text style={{ color: colors.ink, fontSize: 13 }}>{formatCents(projectedCents)}</Text> by the end of {monthName}.
              </Text>
            )}
            <Text style={{ fontSize: 13, lineHeight: 18, color: colors.muted }}>
              No budgets set.{" "}
              <Text onPress={() => router.navigate("/budgets")} style={{ color: colors.ink, fontSize: 13, textDecorationLine: "underline" }}>
                Add a monthly limit
              </Text>{" "}
              to see how you&apos;re pacing.
            </Text>
          </View>
        )}
      </View>
    </Card>
  );
}
