import { useState } from "react";
import { Pressable, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import type { CategorySpend } from "../../../../shared/types";
import { Text } from "@/components/ui";
import { formatCents, formatWhole } from "../../../../src/lib/format";
import { colors, radius } from "@/theme";

const SIZE = 220;
const C = SIZE / 2;
const R = 84;
const STROKE = 14;
const GAP_PX = 3;
const idOf = (c: CategorySpend) => c.categoryId ?? "none";

function arc(a0: number, a1: number) {
  const p = (a: number) => `${C + R * Math.cos(a)} ${C + R * Math.sin(a)}`;
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M${p(a0)}A${R} ${R} 0 ${large} 1 ${p(a1)}`;
}

/** Spending split as a thin ring. Tap a category (ring or legend) to filter the dashboard to it. */
export function CategoryRing({
  categories,
  totalCents,
  selected,
  onSelect,
}: {
  categories: CategorySpend[];
  totalCents: number;
  selected: string | null;
  onSelect: (id: string | null) => void;
}) {
  const [touch, setTouch] = useState<string | null>(null);
  const rows = categories.filter((c) => c.spentCents > 0).sort((a, b) => b.spentCents - a.spentCents);
  const focus = touch ?? selected;
  const focused = rows.find((c) => idOf(c) === focus) ?? null;
  const segments = rows.reduce<{ c: CategorySpend; a0: number; a1: number; sweep: number; end: number }[]>((acc, c) => {
    const start = acc.length > 0 ? acc[acc.length - 1]!.end : -Math.PI / 2;
    const sweep = (c.spentCents / totalCents) * Math.PI * 2;
    const gap = rows.length > 1 ? Math.min(GAP_PX / R, sweep * 0.5) : 0;
    acc.push({ c, a0: start + gap / 2, a1: start + sweep - gap / 2, sweep, end: start + sweep });
    return acc;
  }, []);

  if (rows.length === 0) {
    return (
      <View style={{ alignItems: "center", paddingVertical: 8 }}>
        <View style={{ width: 200, height: 200 }}>
          <Svg width={200} height={200} viewBox={`0 0 ${SIZE} ${SIZE}`}>
            <Circle cx={C} cy={C} r={R} fill="none" stroke={colors.track} strokeWidth={STROKE} />
          </Svg>
          <View style={{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center", padding: 50 }}>
            <Text style={{ textAlign: "center", fontSize: 14, lineHeight: 20, color: colors.muted }}>No spending recorded this month yet.</Text>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View>
      <View style={{ alignSelf: "center", width: 220, height: 220 }}>
        <Svg width={220} height={220} viewBox={`0 0 ${SIZE} ${SIZE}`}>
          <Circle cx={C} cy={C} r={R} fill="none" stroke={colors.track} strokeWidth={STROKE} />
          {segments.map(({ c, a0, a1, sweep }) => {
            const id = idOf(c);
            const isFocus = focus === id;
            return (
              <Path
                key={id}
                d={sweep > Math.PI * 2 - 0.001 ? `${arc(-Math.PI / 2, Math.PI / 2 - 0.001)}${arc(Math.PI / 2, (3 * Math.PI) / 2 - 0.001)}` : arc(a0, a1)}
                fill="none"
                stroke={c.color}
                strokeWidth={isFocus ? STROKE + 5 : STROKE}
                opacity={focus && !isFocus ? 0.3 : 1}
                onPressIn={() => setTouch(id)}
                onPressOut={() => setTouch(null)}
                onPress={() => onSelect(selected === id ? null : id)}
              />
            );
          })}
        </Svg>
        <View pointerEvents="none" style={{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center" }}>
          <View style={{ maxWidth: 120, alignItems: "center" }}>
            <Text numberOfLines={1} style={{ fontSize: 13, lineHeight: 18, color: colors.muted }}>{focused ? focused.name : "Total spent"}</Text>
            <Text style={{ fontSize: 28, lineHeight: 36, fontWeight: "600", letterSpacing: -0.3 }}>{formatWhole(focused ? focused.spentCents : totalCents)}</Text>
            {focused && <Text style={{ fontSize: 12, lineHeight: 18, color: colors.muted }}>{Math.round((focused.spentCents / totalCents) * 100)}% of spending</Text>}
          </View>
        </View>
      </View>
      <View style={{ marginTop: 20, gap: 2 }}>
        {rows.map((c) => {
          const id = idOf(c);
          const pct = (c.spentCents / totalCents) * 100;
          const on = selected === id;
          return (
            <Pressable
              key={id}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => onSelect(on ? null : id)}
              style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, borderRadius: radius.sm, borderWidth: 1, borderColor: on ? colors.goldRing : "transparent", backgroundColor: on ? colors.goldWash : "transparent" }}
            >
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.color }} />
              <Text numberOfLines={1} style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>{c.name}</Text>
              <Text style={{ fontSize: 14, lineHeight: 20, color: colors.inkSecondary, fontVariant: ["tabular-nums"] }}>{formatCents(c.spentCents)}</Text>
              <Text style={{ width: 40, textAlign: "right", fontSize: 12, color: colors.muted, fontVariant: ["tabular-nums"] }}>{pct < 1 ? "<1" : Math.round(pct)}%</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
