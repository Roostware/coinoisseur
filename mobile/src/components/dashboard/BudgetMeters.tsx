import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import type { CategorySpend } from "../../../../shared/types";
import { Button, Meter, Text } from "@/components/ui";
import { formatCents } from "../../../../src/lib/format";
import { colors, radius } from "@/theme";

/**
 * Meters on a track, one per category that has a monthly limit. The thin tick marks where an even
 * pace would be today (current month only). Over-limit rows say so in words and with an icon.
 */
export function BudgetMeters({
  categories,
  selected,
  onSelect,
  paceFraction,
}: {
  categories: CategorySpend[];
  selected: string | null;
  onSelect: (id: string | null) => void;
  /** 0..1 share of the month elapsed, or null for past and future months. */
  paceFraction: number | null;
}) {
  const rows = categories
    .filter((c) => c.monthlyLimitCents !== null && c.monthlyLimitCents > 0)
    .sort((a, b) => b.spentCents / b.monthlyLimitCents! - a.spentCents / a.monthlyLimitCents!);

  if (rows.length === 0) {
    return (
      <View style={{ gap: 16, alignItems: "flex-start" }}>
        <Text style={{ fontSize: 14, lineHeight: 20, color: colors.inkSecondary }}>No budgets yet. Set a monthly limit for a category and its meter shows up here.</Text>
        <Button label="Set a budget" variant="ghost" icon="arrow-forward" onPress={() => router.navigate("/budgets")} />
      </View>
    );
  }
  return (
    <View style={{ gap: 4 }}>
      {rows.map((c) => {
        const limit = c.monthlyLimitCents!;
        const ratio = c.spentCents / limit;
        const over = ratio > 1;
        const id = c.categoryId ?? "none";
        const on = selected === id;
        return (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onSelect(on ? null : id)}
            style={{ paddingHorizontal: 12, paddingVertical: 10, borderRadius: radius.sm, borderWidth: 1, borderColor: on ? colors.goldRing : "transparent", backgroundColor: on ? colors.goldWash : "transparent" }}
          >
            <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.color }} />
                <Text numberOfLines={1} style={{ fontSize: 14, lineHeight: 20, flexShrink: 1 }}>{c.name}</Text>
              </View>
              <Text style={{ fontSize: 13, color: colors.muted, fontVariant: ["tabular-nums"] }}>
                {formatCents(c.spentCents)} of {formatCents(limit)}
              </Text>
            </View>
            <View style={{ marginTop: 10 }}>
              <Meter fraction={ratio} over={over} pace={paceFraction} />
            </View>
            <View style={{ marginTop: 8, flexDirection: "row", alignItems: "center", gap: 6 }}>
              {over && <Ionicons name="alert-circle-outline" size={14} color={colors.muted} />}
              <Text style={{ fontSize: 12, lineHeight: 18, color: colors.muted }}>{over ? `Over by ${formatCents(c.spentCents - limit)}` : `${formatCents(limit - c.spentCents)} left`}</Text>
            </View>
          </Pressable>
        );
      })}
      {paceFraction !== null && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingTop: 8 }}>
          <View style={{ width: 2, height: 12, borderRadius: 1, backgroundColor: colors.inkSecondary }} />
          <Text style={{ fontSize: 12, lineHeight: 18, color: colors.muted }}>Where an even pace would be today</Text>
        </View>
      )}
    </View>
  );
}
