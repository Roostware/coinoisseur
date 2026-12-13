import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import type { ReceiptSummary } from "../../../../shared/types";
import { Text } from "@/components/ui";
import { formatCents, formatDayLong, monthShort, toIsoDate } from "../../../../src/lib/format";
import { heatLevels, isSpend, matches, type CategoryFilter } from "../../../../src/lib/spend";
import { colors } from "@/theme";

const GAP = 3;
const MIN_CELL = 11;
const MAX_CELL = 22;
const LABEL_W = 30;
const HEAD_H = 18;
const MAX_WEEKS = 52;
const WEEKDAYS = ["", "Mon", "", "Wed", "", "Fri", ""];

const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/**
 * Spending days on the design system's heat scale, GitHub-style: weeks across, weekdays down. It
 * fills the width it is given. Tap a day to read it and jump the dashboard to it.
 */
export function SpendHeatmap({
  receipts,
  truncated,
  category,
  selectedDay,
  onSelectDay,
}: {
  receipts: ReceiptSummary[];
  /** True when the receipt list hit its limit, so older days may be missing. */
  truncated: boolean;
  category: CategoryFilter;
  selectedDay: string | null;
  onSelectDay: (day: string | null) => void;
}) {
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<string | null>(null);

  const totals = useMemo(() => {
    const t = new Map<string, { cents: number; count: number }>();
    for (const r of receipts) {
      if (!isSpend(r) || !matches(r, category, null)) continue;
      const cur = t.get(r.purchaseDate) ?? { cents: 0, count: 0 };
      cur.cents += r.totalCents;
      cur.count += 1;
      t.set(r.purchaseDate, cur);
    }
    return t;
  }, [receipts, category]);

  const grid = useMemo(() => {
    const today = new Date();
    const todayIso = toIsoDate(today);
    const avail = Math.max(0, width - LABEL_W);
    let weeks = Math.max(8, Math.min(MAX_WEEKS, Math.floor((avail + GAP) / (MIN_CELL + GAP))));
    if (truncated) {
      const oldest = receipts.filter(isSpend).map((r) => r.purchaseDate).sort()[0];
      if (oldest) {
        const [y, m, d] = oldest.split("-").map(Number);
        const days = Math.ceil((today.getTime() - new Date(y!, m! - 1, d!).getTime()) / 86_400_000);
        weeks = Math.max(8, Math.min(weeks, Math.ceil(days / 7) + 1));
      }
    }
    const cell = Math.max(MIN_CELL, Math.min(MAX_CELL, Math.floor((avail - (weeks - 1) * GAP) / weeks)));
    const thisSunday = addDays(today, -today.getDay());
    const start = addDays(thisSunday, -(weeks - 1) * 7);
    const days: { iso: string; col: number; row: number; future: boolean }[] = [];
    for (let w = 0; w < weeks; w++) {
      for (let r = 0; r < 7; r++) {
        const iso = toIsoDate(addDays(start, w * 7 + r));
        days.push({ iso, col: w, row: r, future: iso > todayIso });
      }
    }
    const levels = heatLevels(days.map((d) => (d.future ? 0 : (totals.get(d.iso)?.cents ?? 0))));
    const months: { col: number; label: string }[] = [];
    let prev = "";
    for (let w = 0; w < weeks; w++) {
      const date = addDays(start, w * 7);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      if (key !== prev) {
        months.push({ col: w, label: monthShort(key) });
        prev = key;
      }
    }
    return { weeks, cell, days, levels, months };
  }, [width, truncated, receipts, totals]);

  const step = grid.cell + GAP;
  const shownDay = active ?? selectedDay;
  const info = shownDay ? totals.get(shownDay) : undefined;
  const hasAny = totals.size > 0;

  return (
    <View onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}>
      {width > 0 && (
        <View style={{ height: HEAD_H + 7 * step - GAP, width: LABEL_W + grid.weeks * step - GAP }}>
          {grid.months.map((m) => (
            <Text key={`${m.col}-${m.label}`} style={{ position: "absolute", left: LABEL_W + m.col * step, top: 0, fontSize: 11, lineHeight: 16, color: colors.muted }}>
              {m.label}
            </Text>
          ))}
          {WEEKDAYS.map((w, r) => (
            <Text key={r} style={{ position: "absolute", left: 0, top: HEAD_H + r * step, height: grid.cell, lineHeight: grid.cell, fontSize: 10, color: colors.muted }}>
              {w}
            </Text>
          ))}
          {grid.days.map((d, i) => {
            if (d.future) return null;
            const level = grid.levels[i] ?? 0;
            const picked = selectedDay === d.iso;
            return (
              <Pressable
                key={d.iso}
                accessibilityLabel={`${formatDayLong(d.iso)}: ${formatCents(totals.get(d.iso)?.cents ?? 0)}`}
                onPressIn={() => setActive(d.iso)}
                onPressOut={() => setActive(null)}
                onPress={() => onSelectDay(picked ? null : d.iso)}
                style={{
                  position: "absolute",
                  left: LABEL_W + d.col * step,
                  top: HEAD_H + d.row * step,
                  width: grid.cell,
                  height: grid.cell,
                  borderRadius: 3,
                  backgroundColor: colors.heat[level] ?? colors.heat[0],
                  borderWidth: picked ? 2 : 0,
                  borderColor: colors.ink,
                }}
              />
            );
          })}
        </View>
      )}
      <View style={{ marginTop: 12, minHeight: 36 }}>
        {shownDay ? (
          <Text style={{ fontSize: 13, lineHeight: 18, color: colors.inkSecondary }}>
            <Text style={{ fontSize: 13, fontWeight: "500" }}>{formatDayLong(shownDay)}</Text>
            {info ? ` · ${formatCents(info.cents)} across ${info.count} ${info.count === 1 ? "receipt" : "receipts"}` : " · No spending"}
          </Text>
        ) : (
          <Text style={{ fontSize: 12, lineHeight: 18, color: colors.muted }}>{hasAny ? "Tap a day to see what you spent." : "Days you spend on show up here."}</Text>
        )}
        <View style={{ marginTop: 8, flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Text style={{ fontSize: 11, color: colors.muted }}>Less</Text>
          {colors.heat.map((c, i) => (
            <View key={i} style={{ width: 11, height: 11, borderRadius: 2, backgroundColor: c }} />
          ))}
          <Text style={{ fontSize: 11, color: colors.muted }}>More</Text>
        </View>
      </View>
    </View>
  );
}
