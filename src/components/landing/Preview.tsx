import type { CSSProperties } from "react";
import { CheckIcon } from "./Icons";
import { HEAT_CLASSES, heatColumns } from "./heat";
import { Skeleton, Swap } from "./Swap";

/**
 * Illustrative product preview built from the design system's own chart marks:
 * a 12px split bar, 6px meters on a track, and the 12px activity heatmap.
 * Everything is static sample data, so it renders at build time.
 *
 * With motion allowed, a receipt loops through being scanned, read and filed, and the
 * dashboard behind it picks up the new total (see the mg-demo rules in globals.css).
 * With reduced motion it shows the finished state. The whole figure is exposed to
 * screen readers as one described image.
 */

const SPLIT = [
  { name: "Groceries", amount: "$660", before: "$637", share: 38, fill: "bg-mg-cat-groceries" },
  { name: "Dining", amount: "$418", share: 24, fill: "bg-mg-cat-dining" },
  { name: "Transport", amount: "$244", share: 14, fill: "bg-mg-cat-transport" },
  { name: "Other", amount: "$420", share: 24, fill: "bg-mg-cat-other" },
];

const METERS: Array<{ name: string; spent: string; limit: string; pct: number; fill: string }> = [
  { name: "Dining", spent: "$418", limit: "$600", pct: 70, fill: "bg-mg-cat-dining" },
  { name: "Transport", spent: "$244", limit: "$300", pct: 81, fill: "bg-mg-cat-transport" },
];

const HEAT = heatColumns(15);

const RECEIPT_ITEMS: Array<{ name: string; amount: string; step: "a" | "b" | "c"; width: string }> = [
  { name: "Sourdough loaf", amount: "$6.50", step: "a", width: "96px" },
  { name: "Free-range eggs", amount: "$7.20", step: "b", width: "108px" },
  { name: "Oat milk x2", amount: "$9.80", step: "c", width: "80px" },
];

export function Preview() {
  return (
    <figure
      className="relative mx-auto w-full max-w-[560px] lg:mx-0"
      role="img"
      aria-label="Sample dashboard: $1,742 spent this month against a $2,400 budget, split across groceries, dining, transport and other, with a Corner Market receipt read and filed under groceries."
    >
      <div className="rounded-mg-md border border-mg-border bg-mg-surface p-6 shadow-mg-card" aria-hidden="true">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[13px] leading-[18px] text-mg-muted" data-px="text">Spent this month</p>
            <Swap
              step="e"
              px
              className="mt-1 text-[56px] font-semibold leading-[64px] tracking-[-0.02em] text-mg-ink"
              before="$1,719"
              after="$1,742"
            />
          </div>
          <p className="mt-1 rounded-mg-sm border border-mg-border-strong px-2.5 py-1 text-xs leading-[18px] text-mg-ink-2" data-px="text">
            <Swap step="e" before="72%" after="73%" /> of $2,400
          </p>
        </div>

        {/* 12px split bar with a 2px gap between segments */}
        <div className="mt-5 flex h-3 gap-[2px]">
          {SPLIT.map((s, i) => (
            <div
              key={s.name}
              data-px="fill"
              className={`mg-grow rounded-mg-sm ${s.fill}`}
              style={{ flexGrow: s.share, flexBasis: 0, "--mg-delay": `${500 + i * 120}ms` } as CSSProperties}
            />
          ))}
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
          {SPLIT.map((s) => (
            <li key={s.name} className="flex items-center gap-2 text-[13px] leading-[18px] text-mg-ink-2" data-px="text">
              <span className={`size-2 shrink-0 rounded-full ${s.fill}`} />
              <span className="truncate">{s.name}</span>
              <span className="text-mg-muted">
                {s.before ? <Swap step="e" before={s.before} after={s.amount} /> : s.amount}
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-6 border-t border-mg-border pt-5">
          <p className="text-xs font-medium uppercase leading-4 tracking-[0.06em] text-mg-label" data-px="text">Budgets</p>
          <ul className="mt-3 space-y-3.5">
            {/* Groceries picks up the new receipt: the last 3.5% of the bar is added at step e. */}
            <li>
              <div className="flex items-baseline justify-between text-[13px] leading-[18px]">
                <span className="text-mg-ink" data-px="text">Groceries</span>
                <span className="text-mg-muted" data-px="text">
                  <Swap step="e" before="$637" after="$660" /> of $700
                </span>
              </div>
              <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-mg-xs bg-mg-track" data-px="fill">
                <div
                  data-px="fill"
                  className="mg-grow h-full bg-mg-cat-groceries"
                  style={{ width: "90.6%", "--mg-delay": "700ms" } as CSSProperties}
                />
                <div className="mg-demo-e h-full bg-mg-ink" style={{ width: "3.4%" }} />
              </div>
            </li>
            {METERS.map((m, i) => (
              <li key={m.name}>
                <div className="flex items-baseline justify-between text-[13px] leading-[18px]">
                  <span className="text-mg-ink" data-px="text">{m.name}</span>
                  <span className="text-mg-muted" data-px="text">
                    {m.spent} of {m.limit}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-mg-xs bg-mg-track" data-px="fill">
                  <div
                    data-px="fill"
                    className={`mg-grow h-full rounded-mg-xs ${m.fill}`}
                    style={{ width: `${m.pct}%`, "--mg-delay": `${820 + i * 120}ms` } as CSSProperties}
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-6 border-t border-mg-border pt-5">
          <p className="text-xs font-medium uppercase leading-4 tracking-[0.06em] text-mg-label" data-px="text">Spending days</p>
          <div className="mt-3 flex gap-1">
            {HEAT.map((week, w) => (
              <span
                key={w}
                className="mg-cell grid gap-1"
                style={{ "--mg-delay": `${600 + w * 35}ms` } as CSSProperties}
              >
                {week.map((level, d) => (
                  <span key={d} data-px="fill" className={`size-3 rounded-mg-xs ${HEAT_CLASSES[level]}`} />
                ))}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Receipt that is being read, overlapping the dashboard card */}
      <div
        className="mg-rise relative mt-4 w-full rounded-mg-md border border-mg-border-strong bg-mg-raised shadow-mg-popover sm:absolute sm:-bottom-12 sm:-right-6 sm:mt-0 sm:w-[270px] lg:-right-8"
        style={{ "--mg-delay": "900ms" } as CSSProperties}
        aria-hidden="true"
      >
        <div className="relative overflow-hidden rounded-mg-md p-5">
          <span className="mg-scan" />
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-base font-semibold leading-6 text-mg-ink">
                <Swap step="a" px before={<Skeleton width="112px" />} after="Corner Market" />
              </p>
              <p className="text-xs leading-[18px] text-mg-muted">
                <Swap step="a" px before={<Skeleton width="72px" />} after="14 Mar · 3 items" />
              </p>
            </div>
            <Swap
              step="d"
              className="shrink-0"
              before={
                <span className="inline-flex items-center gap-1.5 rounded-mg-sm border border-mg-border-strong px-2 py-1 text-xs leading-4 text-mg-muted">
                  <span className="size-1.5 rounded-full bg-mg-muted" />
                  Reading
                </span>
              }
              after={
                <span className="inline-flex items-center gap-1.5 rounded-mg-sm border border-mg-ring bg-mg-wash px-2 py-1 text-xs leading-4 text-mg-ink">
                  <span className="grid size-3.5 place-items-center rounded-full bg-mg-gold text-mg-on-gold">
                    <CheckIcon size={10} />
                  </span>
                  Ready
                </span>
              }
            />
          </div>
          <ul className="mt-3 space-y-1 border-t border-dashed border-mg-border-strong pt-3">
            {RECEIPT_ITEMS.map((it) => (
              <li key={it.name} className="flex justify-between text-[13px] leading-[18px] text-mg-ink-2">
                <Swap step={it.step} px before={<Skeleton width={it.width} />} after={it.name} />
                <Swap
                  step={it.step}
                  px
                  className="tabular-nums text-mg-muted"
                  before={<Skeleton width="36px" />}
                  after={it.amount}
                />
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center justify-between border-t border-dashed border-mg-border-strong pt-3">
            <span className="flex items-center gap-2 text-[13px] leading-[18px] text-mg-muted">
              <Swap
                step="d"
                before="Filing"
                after={
                  <span className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-mg-cat-groceries" />
                    Filed under Groceries
                  </span>
                }
              />
            </span>
            <Swap
              step="d"
              px
              className="text-base font-semibold leading-6 tabular-nums text-mg-ink"
              before={<Skeleton width="48px" />}
              after="$23.50"
            />
          </div>
        </div>
      </div>
      <figcaption className="sr-only">Sample data for illustration.</figcaption>
    </figure>
  );
}
