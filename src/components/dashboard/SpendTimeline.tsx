"use client";

import { useId, useMemo, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { useWidth } from "@/lib/chart";
import { formatCents, formatCompact, formatDayLong } from "@/lib/format";
import { cumulative, dayKey, niceScale } from "@/lib/spend";

type Mode = "total" | "daily";

interface Props {
  month: string;
  /** Cents per day for the selected month (already filtered by category). */
  daily: number[];
  counts: number[];
  /** Cents per day for the previous month, same filter. */
  prevDaily: number[];
  /** Monthly budget in cents (or null) and what to call it. */
  budgetCents: number | null;
  budgetLabel: string;
  /** Index of today within this month, or null when the month is not the current one. */
  todayIndex: number | null;
  selectedDay: string | null;
  onSelectDay: (day: string | null) => void;
}

const M = { top: 16, right: 16, bottom: 30, left: 52 };

/**
 * The dashboard's main chart. A 2px running-total line (or per-day bars) with last month as a
 * ghost line, the budget as a dashed rule and a dotted projection at the current pace.
 * Pointer, touch-drag and keyboard (arrows, Home/End, Enter) all drive the same tooltip; a day can be
 * picked to filter the rest of the dashboard. The values are also offered as a table for screen readers.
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
}: Props) {
  const [wrapRef, width] = useWidth<HTMLDivElement>();
  const [mode, setMode] = useState<Mode>("total");
  const [active, setActive] = useState<number | null>(null);
  const gradId = useId();
  const n = daily.length;

  const cum = useMemo(() => cumulative(daily), [daily]);
  const prevCum = useMemo(() => cumulative(prevDaily), [prevDaily]);
  const last = todayIndex ?? n - 1; // last day that has happened
  const total = cum[last] ?? 0;
  const projected =
    todayIndex !== null && todayIndex >= 1 && total > 0 ? Math.round((total / (todayIndex + 1)) * n) : null;
  const dailyBudget = budgetCents !== null ? budgetCents / n : null;

  const height = width < 520 ? 240 : width < 960 ? 290 : 340;
  const plotW = Math.max(0, width - M.left - M.right);
  const plotH = height - M.top - M.bottom;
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

  function idxFromPointer(e: PointerEvent<SVGRectElement>): number {
    const rect = e.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - rect.left) / rect.width) * n)));
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const cur = active ?? last;
    const move = (to: number) => {
      e.preventDefault();
      setActive(Math.max(0, Math.min(n - 1, to)));
    };
    if (e.key === "ArrowRight") move(cur + 1);
    else if (e.key === "ArrowLeft") move(cur - 1);
    else if (e.key === "Home") move(0);
    else if (e.key === "End") move(n - 1);
    else if (e.key === "PageDown") move(cur + 7);
    else if (e.key === "PageUp") move(cur - 7);
    else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const k = dayKey(month, cur + 1);
      onSelectDay(selectedDay === k ? null : k);
    } else if (e.key === "Escape") {
      setActive(null);
      onSelectDay(null);
    }
  }

  // Tooltip content for the active day.
  const tip = active !== null ? describe(active) : null;
  function describe(i: number) {
    const future = todayIndex !== null && i > todayIndex;
    const prevSame = prevCum.length > 0 ? (prevCum[Math.min(i, prevCum.length - 1)] ?? 0) : null;
    const diff = prevSame !== null && !future ? (cum[i] ?? 0) - prevSame : null;
    return { future, spent: daily[i] ?? 0, count: counts[i] ?? 0, mtd: cum[i] ?? 0, diff, prevSame };
  }
  const tipLeft = active !== null ? Math.max(4, Math.min(width - 196, x(active) - 96)) : 0;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] leading-[18px] text-mg-ink-2">
          <li className="flex items-center gap-2">
            <span className="h-0.5 w-5 rounded-full bg-mg-gold" aria-hidden="true" />
            {mode === "total" ? "This month" : "Spent per day"}
          </li>
          {mode === "total" && prevLine.length > 0 && (
            <li className="flex items-center gap-2">
              <span className="h-0.5 w-5 rounded-full bg-mg-control" aria-hidden="true" />
              Last month
            </li>
          )}
          {mode === "total" && projected !== null && (
            <li className="flex items-center gap-2">
              <span className="w-5 border-t-2 border-dotted border-mg-gold" aria-hidden="true" />
              Projected
            </li>
          )}
          {budgetCents !== null && (
            <li className="flex items-center gap-2">
              <span className="w-5 border-t border-dashed border-mg-ink-2" aria-hidden="true" />
              {mode === "total" ? budgetLabel : "Daily budget"}
            </li>
          )}
        </ul>
        <div className="mg-seg" role="group" aria-label="Chart view">
          <button type="button" aria-pressed={mode === "total"} onClick={() => setMode("total")}>
            Running total
          </button>
          <button type="button" aria-pressed={mode === "daily"} onClick={() => setMode("daily")}>
            Per day
          </button>
        </div>
      </div>

      <div
        ref={wrapRef}
        className="mg-focus relative mt-4 rounded-mg-sm outline-none"
        style={{ height }}
        tabIndex={0}
        role="group"
        aria-label={`Spending in ${month}. Use the left and right arrow keys to inspect a day, and Enter to filter the dashboard to it.`}
        onKeyDown={onKeyDown}
        onFocus={(e) => {
          if (e.currentTarget === e.target && active === null) setActive(last);
        }}
        onBlur={() => setActive(null)}
      >
        {width > 0 && (
          <svg width={width} height={height} className="block touch-pan-y select-none" aria-hidden="true">
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#e9bc22" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#e9bc22" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* grid + y labels */}
            {ticks.map((v) => (
              <g key={v}>
                <line x1={M.left} x2={width - M.right} y1={y(v)} y2={y(v)} stroke="var(--mg-border-strong)" strokeWidth={1} />
                <text x={M.left - 10} y={y(v) + 4} textAnchor="end" fontSize={12} fill="var(--mg-ink-muted)">
                  {formatCompact(v)}
                </text>
              </g>
            ))}
            {xLabelsSpaced.map((i) => (
              <text key={i} x={x(i)} y={height - 8} textAnchor="middle" fontSize={12} fill="var(--mg-ink-muted)">
                {i + 1}
              </text>
            ))}

            {/* selected-day band */}
            {selectedIdx !== null && selectedIdx >= 0 && selectedIdx < n && (
              <rect x={M.left + selectedIdx * bw} y={M.top} width={bw} height={plotH} fill="var(--mg-gold-wash)" />
            )}

            {/* budget rule */}
            {budgetCents !== null && mode === "total" && (
              <g>
                <line x1={M.left} x2={width - M.right} y1={y(budgetCents)} y2={y(budgetCents)} stroke="var(--mg-ink-secondary)" strokeWidth={1} strokeDasharray="5 5" />
                <text x={M.left + 6} y={y(budgetCents) - 6} fontSize={12} fill="var(--mg-ink-secondary)">
                  {budgetLabel} {formatCompact(budgetCents)}
                </text>
              </g>
            )}
            {dailyBudget !== null && mode === "daily" && (
              <line x1={M.left} x2={width - M.right} y1={y(dailyBudget)} y2={y(dailyBudget)} stroke="var(--mg-ink-secondary)" strokeWidth={1} strokeDasharray="5 5" />
            )}

            {mode === "total" ? (
              <g key={`total-${month}-${daily.length}-${total}`}>
                {prevLine.length > 1 && (
                  <polyline points={prevLine.join(" ")} fill="none" stroke="var(--mg-border-control)" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
                )}
                {total > 0 && <path d={areaPath} fill={`url(#${gradId})`} className="mg-fade" style={{ "--mg-delay": "500ms" } as CSSProperties} />}
                {projected !== null && todayIndex !== null && (
                  <line x1={x(todayIndex)} y1={y(total)} x2={x(n - 1)} y2={y(projected)} stroke="var(--mg-gold)" strokeWidth={2} strokeDasharray="1 6" strokeLinecap="round" opacity={0.85} />
                )}
                {total > 0 && (
                  <polyline
                    points={line.join(" ")}
                    pathLength={1}
                    fill="none"
                    stroke="var(--mg-gold)"
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    className="mg-draw"
                    style={{ "--mg-len": 1 } as CSSProperties}
                  />
                )}
                {total > 0 && <circle cx={x(last)} cy={y(total)} r={4} fill="var(--mg-gold)" stroke="var(--mg-surface)" strokeWidth={2} />}
              </g>
            ) : (
              <g key={`daily-${month}-${total}`}>
                {daily.map((v, i) => {
                  const future = todayIndex !== null && i > todayIndex;
                  if (future || v <= 0) return null;
                  const h = Math.max(2, plotH - (y(v) - M.top));
                  const picked = selectedIdx === i || active === i;
                  return (
                    <rect
                      key={i}
                      x={x(i) - Math.max(1, bw * 0.34)}
                      y={y(v)}
                      width={Math.max(2, bw * 0.68)}
                      height={h}
                      rx={3}
                      fill={picked ? "var(--mg-gold)" : "var(--mg-heat-3)"}
                      className="mg-bar"
                      style={{ "--mg-delay": `${Math.min(i * 12, 400)}ms` } as CSSProperties}
                    />
                  );
                })}
              </g>
            )}

            {/* crosshair */}
            {active !== null && (
              <g>
                <line x1={x(active)} x2={x(active)} y1={M.top} y2={M.top + plotH} stroke="var(--mg-ink-secondary)" strokeWidth={1} opacity={0.6} />
                {mode === "total" && !(todayIndex !== null && active > todayIndex) && (
                  <circle cx={x(active)} cy={y(cum[active] ?? 0)} r={5} fill="var(--mg-gold)" stroke="var(--mg-surface)" strokeWidth={2} />
                )}
              </g>
            )}

            {/* pointer surface */}
            <rect
              x={M.left}
              y={M.top}
              width={plotW}
              height={plotH}
              fill="transparent"
              className="cursor-pointer"
              onPointerMove={(e) => setActive(idxFromPointer(e))}
              onPointerDown={(e) => setActive(idxFromPointer(e))}
              onPointerLeave={(e) => {
                if (e.pointerType === "mouse") setActive(null);
              }}
              onClick={(e) => {
                const i = idxFromPointer(e as unknown as PointerEvent<SVGRectElement>);
                const k = dayKey(month, i + 1);
                onSelectDay(selectedDay === k ? null : k);
              }}
            />
          </svg>
        )}

        {!hasData && width > 0 && (
          <p className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-sm text-mg-muted">
            Nothing to chart yet. Scan a receipt and your month appears here.
          </p>
        )}

        {tip && active !== null && (
          <div className="mg-tooltip absolute z-10 w-[192px]" style={{ left: tipLeft, top: 4 }}>
            <p className="text-xs font-medium leading-4 text-mg-ink">{formatDayLong(dayKey(month, active + 1))}</p>
            {tip.future ? (
              <p className="mt-1 text-mg-muted">Hasn&apos;t happened yet</p>
            ) : (
              <>
                <p className="mt-1 flex justify-between gap-3">
                  <span className="text-mg-ink-2">That day</span>
                  <span className="font-medium tabular-nums">{formatCents(tip.spent)}</span>
                </p>
                <p className="flex justify-between gap-3">
                  <span className="text-mg-ink-2">Month to date</span>
                  <span className="font-medium tabular-nums">{formatCents(tip.mtd)}</span>
                </p>
                <p className="mt-1 text-xs leading-4 text-mg-muted">
                  {tip.count === 0 ? "No receipts" : `${tip.count} receipt${tip.count === 1 ? "" : "s"}`}
                  {tip.diff !== null && Math.abs(tip.diff) >= 100 && mode === "total" && (
                    <>
                      {" · "}
                      {formatCompact(Math.abs(tip.diff))} {tip.diff > 0 ? "above" : "below"} last month
                    </>
                  )}
                </p>
              </>
            )}
          </div>
        )}
      </div>

      <p className="sr-only" aria-live="polite">
        {active !== null && tip && !tip.future
          ? `${formatDayLong(dayKey(month, active + 1))}: ${formatCents(tip.spent)} spent, ${formatCents(tip.mtd)} for the month so far.`
          : ""}
      </p>
      <table className="sr-only">
        <caption>Spending by day for {month}</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Spent</th>
            <th scope="col">Month to date</th>
          </tr>
        </thead>
        <tbody>
          {daily.map((v, i) => (
            <tr key={i}>
              <th scope="row">{formatDayLong(dayKey(month, i + 1))}</th>
              <td>{formatCents(v)}</td>
              <td>{formatCents(cum[i] ?? 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
