"use client";

import { useMemo, useState, type CSSProperties, type KeyboardEvent } from "react";
import type { ReceiptSummary } from "../../../shared/types";
import { useWidth } from "@/lib/chart";
import { formatCents, formatDayLong, monthShort, toIsoDate } from "@/lib/format";
import { heatLevels, isSpend, matches, type CategoryFilter } from "@/lib/spend";

const GAP = 4;
const MIN_CELL = 12;
const MAX_CELL = 22;
const LABEL_W = 34;
const HEAD_H = 20;
const MAX_WEEKS = 52;
const WEEKDAYS = ["", "Mon", "", "Wed", "", "Fri", ""];

const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/**
 * Spending days on the design system's heat scale. It fills the width it is given: more weeks and
 * larger squares on big screens, fewer on phones. Hover, arrow keys or tap to read a day; click to jump
 * the dashboard to it.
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
  const [wrapRef, width] = useWidth<HTMLDivElement>();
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
    const days: Array<{ iso: string; col: number; row: number; future: boolean }> = [];
    for (let w = 0; w < weeks; w++) {
      for (let r = 0; r < 7; r++) {
        const date = addDays(start, w * 7 + r);
        const iso = toIsoDate(date);
        days.push({ iso, col: w, row: r, future: iso > todayIso });
      }
    }
    const levels = heatLevels(days.map((d) => (d.future ? 0 : (totals.get(d.iso)?.cents ?? 0))));
    const months: Array<{ col: number; label: string }> = [];
    let prev = "";
    for (let w = 0; w < weeks; w++) {
      const date = addDays(start, w * 7);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      if (key !== prev) {
        months.push({ col: w, label: monthShort(key) });
        prev = key;
      }
    }
    return { weeks, cell, days, levels, months, todayIso };
  }, [width, truncated, receipts, totals]);

  const step = grid.cell + GAP;
  const gridW = grid.weeks * step - GAP;
  const posOf = (iso: string) => grid.days.find((d) => d.iso === iso);
  const activeDay = active ? posOf(active) : null;
  const activeInfo = active ? totals.get(active) : undefined;

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const cur = active ?? grid.todayIso;
    const [y, m, d] = cur.split("-").map(Number);
    const base = new Date(y!, m! - 1, d!);
    const delta: Record<string, number> = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };
    if (e.key in delta) {
      e.preventDefault();
      const next = toIsoDate(addDays(base, delta[e.key]!));
      const nd = posOf(next);
      if (nd && !nd.future) setActive(next);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelectDay(selectedDay === cur ? null : cur);
    } else if (e.key === "Escape") {
      setActive(null);
    }
  }

  const spendingDays = grid.days.filter((d) => (totals.get(d.iso)?.cents ?? 0) > 0 && !d.future);

  return (
    <div ref={wrapRef}>
      {width > 0 && (
        <div
          className="mg-focus relative rounded-mg-sm outline-none"
          style={{ height: HEAD_H + 7 * step - GAP, width: LABEL_W + gridW }}
          tabIndex={0}
          role="group"
          aria-label="Spending days. Use the arrow keys to move between days and Enter to jump to one."
          onKeyDown={onKeyDown}
          onFocus={(e) => {
            if (e.currentTarget === e.target && active === null) setActive(grid.todayIso);
          }}
          onBlur={() => setActive(null)}
          onPointerLeave={() => setActive(null)}
        >
          {grid.months.map((m) => (
            <span
              key={`${m.col}-${m.label}`}
              className="absolute text-xs leading-4 text-mg-muted"
              style={{ left: LABEL_W + m.col * step, top: 0 }}
              aria-hidden="true"
            >
              {m.label}
            </span>
          ))}
          {WEEKDAYS.map((w, r) => (
            <span
              key={r}
              className="absolute text-xs text-mg-muted"
              style={{ left: 0, top: HEAD_H + r * step, height: grid.cell, lineHeight: `${grid.cell}px` }}
              aria-hidden="true"
            >
              {w}
            </span>
          ))}
          {grid.days.map((d, i) => {
            if (d.future) return null;
            const level = grid.levels[i] ?? 0;
            const picked = selectedDay === d.iso;
            return (
              <span
                key={d.iso}
                onPointerEnter={() => setActive(d.iso)}
                onPointerDown={() => setActive(d.iso)}
                onClick={() => onSelectDay(picked ? null : d.iso)}
                className="mg-cell absolute cursor-pointer rounded-mg-xs"
                style={
                  {
                    left: LABEL_W + d.col * step,
                    top: HEAD_H + d.row * step,
                    width: grid.cell,
                    height: grid.cell,
                    background: `var(--mg-heat-${level})`,
                    outline: picked ? "2px solid var(--mg-gold)" : active === d.iso ? "2px solid var(--mg-ink-secondary)" : "none",
                    outlineOffset: 1,
                    "--mg-delay": `${Math.min(d.col * 12, 500)}ms`,
                  } as CSSProperties
                }
                aria-hidden="true"
              />
            );
          })}

          {active && activeDay && !activeDay.future && (
            <div
              className="mg-tooltip absolute z-10 w-max max-w-[220px]"
              style={{
                left: Math.max(0, Math.min(LABEL_W + gridW - 190, LABEL_W + activeDay.col * step - 80)),
                top: HEAD_H + (activeDay.row > 3 ? activeDay.row * step - 66 : activeDay.row * step + step + 6),
              }}
            >
              <p className="text-xs font-medium leading-4">{formatDayLong(active)}</p>
              <p className="mt-0.5 text-mg-ink-2">
                {activeInfo
                  ? `${formatCents(activeInfo.cents)} · ${activeInfo.count} receipt${activeInfo.count === 1 ? "" : "s"}`
                  : "No spending"}
              </p>
            </div>
          )}
        </div>
      )}

      <div className="mt-4 flex items-center justify-between gap-4 text-xs leading-[18px] text-mg-muted">
        <p>{spendingDays.length === 0 ? "No spending days in this stretch yet." : `${spendingDays.length} spending days`}</p>
        <div className="flex items-center gap-1.5" aria-hidden="true">
          Less
          {[0, 1, 2, 3, 4].map((l) => (
            <span key={l} className="size-3 rounded-mg-xs" style={{ background: `var(--mg-heat-${l})` }} />
          ))}
          More
        </div>
      </div>

      <ul className="sr-only">
        {spendingDays.map((d) => (
          <li key={d.iso}>
            {formatDayLong(d.iso)}: {formatCents(totals.get(d.iso)!.cents)}
          </li>
        ))}
      </ul>
    </div>
  );
}
