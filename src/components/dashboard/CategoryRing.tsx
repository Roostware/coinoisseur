"use client";

import { useState } from "react";
import type { CategorySpend } from "../../../shared/types";
import { formatCents, formatWhole } from "@/lib/format";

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

/**
 * Spending split as a thin ring. Hover or focus a legend row (or the ring) to read one category in the
 * middle; click to filter the dashboard to it. The legend rows are the accessible controls.
 */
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
  const [hover, setHover] = useState<string | null>(null);
  const rows = categories.filter((c) => c.spentCents > 0).sort((a, b) => b.spentCents - a.spentCents);
  const focus = hover ?? selected;
  const focused = rows.find((c) => idOf(c) === focus) ?? null;

  const segments = rows.reduce<Array<{ c: CategorySpend; a0: number; a1: number; sweep: number; end: number }>>(
    (acc, c) => {
      const start = acc.length > 0 ? acc[acc.length - 1]!.end : -Math.PI / 2;
      const sweep = (c.spentCents / totalCents) * Math.PI * 2;
      const gap = rows.length > 1 ? Math.min(GAP_PX / R, sweep * 0.5) : 0;
      acc.push({ c, a0: start + gap / 2, a1: start + sweep - gap / 2, sweep, end: start + sweep });
      return acc;
    },
    [],
  );

  if (rows.length === 0) {
    return (
      <div className="grid place-items-center py-10 text-center text-sm text-mg-muted">
        <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
          <circle cx={C} cy={C} r={R} fill="none" stroke="var(--mg-track)" strokeWidth={STROKE} />
        </svg>
        <p className="-mt-28 mb-20 max-w-[160px]">No spending recorded this month yet.</p>
      </div>
    );
  }

  return (
    <div>
      <div className="relative mx-auto w-full max-w-[240px]">
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="block w-full" aria-hidden="true">
          <circle cx={C} cy={C} r={R} fill="none" stroke="var(--mg-track)" strokeWidth={STROKE} />
          {segments.map(({ c, a0, a1, sweep }, i) => {
            const id = idOf(c);
            const isFocus = focus === id;
            return (
              <path
                key={id}
                d={sweep > Math.PI * 2 - 0.001 ? `${arc(-Math.PI / 2, Math.PI / 2 - 0.001)}${arc(Math.PI / 2, (3 * Math.PI) / 2 - 0.001)}` : arc(a0, a1)}
                fill="none"
                stroke={c.color}
                strokeWidth={isFocus ? STROKE + 5 : STROKE}
                strokeLinecap="butt"
                opacity={focus && !isFocus ? 0.3 : 1}
                className="mg-fade cursor-pointer"
                style={{ transition: "stroke-width 150ms, opacity 150ms", "--mg-delay": `${i * 70}ms` } as React.CSSProperties}
                onPointerEnter={() => setHover(id)}
                onPointerLeave={() => setHover(null)}
                onClick={() => onSelect(selected === id ? null : id)}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div className="max-w-[120px]">
            <p className="truncate text-[13px] leading-[18px] text-mg-muted">{focused ? focused.name : "Total spent"}</p>
            <p className="text-[28px] font-semibold leading-9 tracking-[-0.01em] text-mg-ink">
              {formatWhole(focused ? focused.spentCents : totalCents)}
            </p>
            {focused && (
              <p className="text-xs leading-[18px] text-mg-muted">
                {Math.round((focused.spentCents / totalCents) * 100)}% of spending
              </p>
            )}
          </div>
        </div>
      </div>

      <ul className="mt-5 space-y-0.5">
        {rows.map((c) => {
          const id = idOf(c);
          const pct = (c.spentCents / totalCents) * 100;
          return (
            <li key={id}>
              <button
                type="button"
                aria-pressed={selected === id}
                onPointerEnter={() => setHover(id)}
                onPointerLeave={() => setHover(null)}
                onFocus={() => setHover(id)}
                onBlur={() => setHover(null)}
                onClick={() => onSelect(selected === id ? null : id)}
                className={`mg-focus mg-row flex min-h-[40px] w-full items-center gap-3 rounded-mg-sm border px-3 text-left text-sm leading-5 ${
                  selected === id ? "border-mg-ring bg-mg-wash" : "border-transparent"
                }`}
              >
                <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: c.color }} aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate text-mg-ink">{c.name}</span>
                <span className="tabular-nums text-mg-ink-2">{formatCents(c.spentCents)}</span>
                <span className="w-10 text-right text-xs tabular-nums text-mg-muted">{pct < 1 ? "<1" : Math.round(pct)}%</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
