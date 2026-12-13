import { useMemo, useState } from "react";
import { View } from "react-native";
import Svg, { Defs, G, Line, LinearGradient, Path, Polyline, Rect, Stop, Text as SvgText, Circle } from "react-native-svg";
import { Segmented, Text } from "@/components/ui";
import { formatCents, formatCompact, formatDayLong } from "../../../../src/lib/format";
import { cumulative, dayKey, niceScale } from "../../../../src/lib/spend";
import { colors } from "@/theme";

type Mode = "total" | "daily";
const M = { top: 16, right: 12, bottom: 28, left: 48 };
const HEIGHT = 260;
const FONT = "IBMPlexSans_400Regular";

/**
 * The dashboard's main chart: a running-total line (or per-day bars) with last month as a ghost
 * line, the budget as a dashed rule and a dotted projection at the current pace. Touch or drag to
 * inspect a day; tap a day to filter the rest of the dashboard to it.
 */
export function SpendTimeline({
  month,
  daily,
  counts,
  prevDaily,
  budgetCents,
  budgetLabel,
  todayIndex,
  selectedDay,
  onSelectDay,
  onScrubbing,
}: {
  month: string;
  daily: number[];
  counts: number[];
  prevDaily: number[];
  budgetCents: number | null;
  budgetLabel: string;
  todayIndex: number | null;
  selectedDay: string | null;
  onSelectDay: (day: string | null) => void;
  /** Lets the parent stop its scroll view while a finger is dragging across the chart. */
  onScrubbing?: (on: boolean) => void;
}) {
  const [width, setWidth] = useState(0);
  const [mode, setMode] = useState<Mode>("total");
  const [active, setActive] = useState<number | null>(null);
  const [start, setStart] = useState<{ x: number; y: number } | null>(null);

  const n = daily.length;
  const cum = useMemo(() => cumulative(daily), [daily]);
  const prevCum = useMemo(() => cumulative(prevDaily), [prevDaily]);
  const last = todayIndex ?? n - 1;
  const total = cum[last] ?? 0;
  const projected = todayIndex !== null && todayIndex >= 1 && total > 0 ? Math.round((total / (todayIndex + 1)) * n) : null;
  const dailyBudget = budgetCents !== null ? budgetCents / n : null;

  const plotW = Math.max(0, width - M.left - M.right);
  const plotH = HEIGHT - M.top - M.bottom;
  const bw = n > 0 ? plotW / n : 0;
  const yMaxRaw =
    mode === "total"
      ? Math.max(budgetCents ?? 0, projected ?? 0, cum[last] ?? 0, prevCum[Math.min(prevCum.length, n) - 1] ?? 0)
      : Math.max(Math.max(...daily, 0), dailyBudget ?? 0);
  const { max: yMax, step } = niceScale(yMaxRaw * 1.04, 4);
  const x = (i: number) => M.left + (i + 0.5) * bw;
  const y = (v: number) => M.top + plotH - (v / yMax) * plotH;
  const ticks: number[] = [];
  for (let v = 0; v <= yMax + 1; v += step) ticks.push(v);

  const labelEvery = Math.max(1, Math.ceil(36 / Math.max(bw, 1)));
  const xLabels: number[] = [];
  for (let i = 0; i < n; i++) if (i === 0 || (i + 1) % labelEvery === 0 || i === n - 1) xLabels.push(i);
  const xLabelsSpaced = xLabels.filter((i, k) => k === 0 || x(i) - x(xLabels[k - 1]!) >= 30);

  const linePoints = (series: number[], upTo: number) => {
    const pts: string[] = [`${M.left},${y(0)}`];
    for (let i = 0; i <= upTo && i < n; i++) pts.push(`${x(i)},${y(series[i] ?? 0)}`);
    return pts;
  };
  const line = linePoints(cum, last);
  const areaPath = `M${line.join("L")}L${x(last)},${y(0)}Z`;
  const prevLine = prevCum.length > 0 ? linePoints(prevCum, Math.min(prevCum.length, n) - 1) : [];
  const selectedIdx = selectedDay?.startsWith(month) ? Number(selectedDay.slice(8, 10)) - 1 : null;
  const hasData = total > 0 || prevCum.some((v) => v > 0);

  const tip = active !== null ? describe(active) : null;
  function describe(i: number) {
    const future = todayIndex !== null && i > todayIndex;
    const prevSame = prevCum.length > 0 ? (prevCum[Math.min(i, prevCum.length - 1)] ?? 0) : null;
    const diff = prevSame !== null && !future ? (cum[i] ?? 0) - prevSame : null;
    return { future, spent: daily[i] ?? 0, count: counts[i] ?? 0, mtd: cum[i] ?? 0, diff };
  }
  const tipLeft = active !== null ? Math.max(4, Math.min(width - 196, x(active) - 96)) : 0;

  return (
    <View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 8 }}>
        <Legend color={colors.gold} label={mode === "total" ? "This month" : "Spent per day"} />
        {mode === "total" && prevLine.length > 0 && <Legend color={colors.control} label="Last month" />}
        {mode === "total" && projected !== null && <Legend color={colors.gold} label="Projected" style="dotted" />}
        {budgetCents !== null && <Legend color={colors.inkSecondary} label={mode === "total" ? budgetLabel : "Daily budget"} style="dashed" />}
      </View>
      <View style={{ marginTop: 12 }}>
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            ["total", "Running total"],
            ["daily", "Per day"],
          ]}
        />
      </View>

      <View style={{ marginTop: 16, height: HEIGHT }} onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}>
        {width > 0 && (
          <Svg width={width} height={HEIGHT}>
            <Defs>
              <LinearGradient id="area" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#e9bc22" stopOpacity="0.28" />
                <Stop offset="1" stopColor="#e9bc22" stopOpacity="0" />
              </LinearGradient>
            </Defs>
            {ticks.map((v) => (
              <G key={v}>
                <Line x1={M.left} x2={width - M.right} y1={y(v)} y2={y(v)} stroke={colors.borderStrong} strokeWidth={1} />
                <SvgText x={M.left - 8} y={y(v) + 4} textAnchor="end" fontSize={11} fill={colors.muted} fontFamily={FONT}>
                  {formatCompact(v)}
                </SvgText>
              </G>
            ))}
            {xLabelsSpaced.map((i) => (
              <SvgText key={i} x={x(i)} y={HEIGHT - 8} textAnchor="middle" fontSize={11} fill={colors.muted} fontFamily={FONT}>
                {i + 1}
              </SvgText>
            ))}
            {selectedIdx !== null && selectedIdx >= 0 && selectedIdx < n && <Rect x={M.left + selectedIdx * bw} y={M.top} width={bw} height={plotH} fill={colors.goldWash} />}
            {budgetCents !== null && mode === "total" && (
              <G>
                <Line x1={M.left} x2={width - M.right} y1={y(budgetCents)} y2={y(budgetCents)} stroke={colors.inkSecondary} strokeWidth={1} strokeDasharray="5 5" />
                <SvgText x={M.left + 6} y={y(budgetCents) - 6} fontSize={11} fill={colors.inkSecondary} fontFamily={FONT}>
                  {budgetLabel} {formatCompact(budgetCents)}
                </SvgText>
              </G>
            )}
            {dailyBudget !== null && mode === "daily" && <Line x1={M.left} x2={width - M.right} y1={y(dailyBudget)} y2={y(dailyBudget)} stroke={colors.inkSecondary} strokeWidth={1} strokeDasharray="5 5" />}
            {mode === "total" ? (
              <G>
                {prevLine.length > 1 && <Polyline points={prevLine.join(" ")} fill="none" stroke={colors.control} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />}
                {total > 0 && <Path d={areaPath} fill="url(#area)" />}
                {projected !== null && todayIndex !== null && (
                  <Line x1={x(todayIndex)} y1={y(total)} x2={x(n - 1)} y2={y(projected)} stroke={colors.gold} strokeWidth={2} strokeDasharray="1 6" strokeLinecap="round" />
                )}
                {total > 0 && <Polyline points={line.join(" ")} fill="none" stroke={colors.gold} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
                {total > 0 && <Circle cx={x(last)} cy={y(total)} r={4} fill={colors.gold} stroke={colors.surface} strokeWidth={2} />}
              </G>
            ) : (
              <G>
                {daily.map((v, i) => {
                  const future = todayIndex !== null && i > todayIndex;
                  if (future || v <= 0) return null;
                  const h = Math.max(2, plotH - (y(v) - M.top));
                  const picked = selectedIdx === i || active === i;
                  return <Rect key={i} x={x(i) - Math.max(1, bw * 0.34)} y={y(v)} width={Math.max(2, bw * 0.68)} height={h} rx={2} fill={picked ? colors.gold : colors.heat[3]} />;
                })}
              </G>
            )}
            {active !== null && (
              <G>
                <Line x1={x(active)} x2={x(active)} y1={M.top} y2={M.top + plotH} stroke={colors.inkSecondary} strokeWidth={1} opacity={0.6} />
                {mode === "total" && !(todayIndex !== null && active > todayIndex) && <Circle cx={x(active)} cy={y(cum[active] ?? 0)} r={5} fill={colors.gold} stroke={colors.surface} strokeWidth={2} />}
              </G>
            )}
          </Svg>
        )}
        {/* Touch surface: drag to inspect a day, tap to filter to it. */}
        {width > 0 && (
          <View
            style={{ position: "absolute", left: M.left, top: M.top, width: plotW, height: plotH }}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderTerminationRequest={() => false}
            onResponderGrant={(e) => {
              setStart({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY });
              onScrubbing?.(true);
              setActive(Math.max(0, Math.min(n - 1, Math.floor((e.nativeEvent.locationX / Math.max(plotW, 1)) * n))));
            }}
            onResponderMove={(e) => setActive(Math.max(0, Math.min(n - 1, Math.floor((e.nativeEvent.locationX / Math.max(plotW, 1)) * n))))}
            onResponderRelease={(e) => {
              onScrubbing?.(false);
              const moved = start ? Math.hypot(e.nativeEvent.pageX - start.x, e.nativeEvent.pageY - start.y) : 0;
              if (moved < 8) {
                const i = Math.max(0, Math.min(n - 1, Math.floor((e.nativeEvent.locationX / Math.max(plotW, 1)) * n)));
                const k = dayKey(month, i + 1);
                onSelectDay(selectedDay === k ? null : k);
              } else {
                setActive(null);
              }
            }}
            onResponderTerminate={() => {
              onScrubbing?.(false);
              setActive(null);
            }}
          />
        )}
        {!hasData && width > 0 && (
          <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 }}>
            <Text style={{ textAlign: "center", fontSize: 14, lineHeight: 20, color: colors.muted }}>Nothing to chart yet. Scan a receipt and your month appears here.</Text>
          </View>
        )}
        {tip && active !== null && (
          <View pointerEvents="none" style={{ position: "absolute", top: 4, left: tipLeft, width: 192, backgroundColor: colors.surfaceRaised, borderRadius: 6, borderWidth: 1, borderColor: colors.borderStrong, padding: 10, elevation: 6 }}>
            <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "500" }}>{formatDayLong(dayKey(month, active + 1))}</Text>
            {tip.future ? (
              <Text style={{ marginTop: 4, fontSize: 13, color: colors.muted }}>Hasn&apos;t happened yet</Text>
            ) : (
              <>
                <TipRow label="That day" value={formatCents(tip.spent)} />
                <TipRow label="Month to date" value={formatCents(tip.mtd)} />
                <Text style={{ marginTop: 4, fontSize: 12, lineHeight: 16, color: colors.muted }}>
                  {tip.count === 0 ? "No receipts" : `${tip.count} receipt${tip.count === 1 ? "" : "s"}`}
                  {tip.diff !== null && Math.abs(tip.diff) >= 100 && mode === "total" ? ` · ${formatCompact(Math.abs(tip.diff))} ${tip.diff > 0 ? "above" : "below"} last month` : ""}
                </Text>
              </>
            )}
          </View>
        )}
      </View>
    </View>
  );
}

function TipRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ marginTop: 4, flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
      <Text style={{ fontSize: 13, color: colors.inkSecondary }}>{label}</Text>
      <Text style={{ fontSize: 13, fontWeight: "500", fontVariant: ["tabular-nums"] }}>{value}</Text>
    </View>
  );
}

function Legend({ color, label, style = "solid" }: { color: string; label: string; style?: "solid" | "dashed" | "dotted" }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <View style={{ width: 20, borderTopWidth: style === "solid" ? 2 : 2, borderTopColor: color, borderStyle: style, borderRadius: 1 }} />
      <Text style={{ fontSize: 13, lineHeight: 18, color: colors.inkSecondary }}>{label}</Text>
    </View>
  );
}
