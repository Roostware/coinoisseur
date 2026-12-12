"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { useCountUp } from "@/lib/chart";
import { formatCents, formatWhole } from "@/lib/format";
import { AlertIcon, CheckIcon, TrendDownIcon, TrendUpIcon } from "@/components/landing/Icons";

/**
 * The one hero number: what you have spent this month, how that compares with last month at the same
 * point, and (when budgets exist) a pace bar. The tick on the bar marks where an even pace would be today.
 */
export function HeroCard({
  monthName,
  totalCents,
  budgetCents,
  /** Spending last month up to the same day (or the whole month, for past months). */
  prevCents,
  /** 1-based day of the month if this is the current month, otherwise null. */
  dayOfMonth,
  daysInMonth,
  projectedCents,
  recentDaily,
}: {
  recentDaily: number[];
  monthName: string;
  totalCents: number;
  budgetCents: number | null;
  prevCents: number | null;
  dayOfMonth: number | null;
  daysInMonth: number;
  projectedCents: number | null;
}) {
  const shown = useCountUp(totalCents / 100);
  const delta = prevCents !== null && (prevCents > 0 || totalCents > 0) ? totalCents - prevCents : null;
  const ratio = budgetCents ? totalCents / budgetCents : null;
  const pace = dayOfMonth !== null ? dayOfMonth / daysInMonth : null;
  const over = budgetCents !== null && totalCents > budgetCents;
  const headingOver = !over && budgetCents !== null && projectedCents !== null && projectedCents > budgetCents;
  const daysLeft = dayOfMonth !== null ? daysInMonth - dayOfMonth : null;

  return (
    <section className="mg-card flex h-full flex-col" aria-labelledby="hero-label">
      <div className="flex items-start justify-between gap-3">
        <h2 id="hero-label" className="text-[13px] leading-[18px] text-mg-muted">
          Spent in {monthName}
        </h2>
        {budgetCents !== null && (
          <span className="inline-flex items-center gap-1.5 rounded-mg-sm border border-mg-border-strong px-2 py-1 text-xs leading-4 text-mg-ink">
            {over || headingOver ? (
              <>
                <AlertIcon size={14} />
                {over ? "Over budget" : "Heading over"}
              </>
            ) : (
              <>
                <span className="grid size-3.5 place-items-center rounded-full bg-mg-gold text-mg-on-gold">
                  <CheckIcon size={10} />
                </span>
                {dayOfMonth === null ? "Within budget" : "On track"}
              </>
            )}
          </span>
        )}
      </div>

      <p className="mt-2 text-[44px] font-semibold leading-[52px] tracking-[-0.02em] text-mg-ink sm:text-[56px] sm:leading-[64px]">
        {formatWhole(Math.round(shown * 100))}
      </p>

      {delta !== null && (
        <p className="mt-2 flex items-center gap-2 text-[13px] leading-[18px] text-mg-ink-2">
          <span className="grid size-6 place-items-center rounded-mg-sm bg-mg-hover text-mg-ink">
            {delta > 0 ? <TrendUpIcon size={14} /> : <TrendDownIcon size={14} />}
          </span>
          {Math.abs(delta) < 100
            ? "About the same as last month"
            : `${formatWhole(Math.abs(delta))} ${delta > 0 ? "more" : "less"} than last month${dayOfMonth !== null ? " so far" : ""}`}
        </p>
      )}

      {recentDaily.some((v) => v > 0) && (
        <div className="mt-6" role="img" aria-label={`Daily spending over the last ${recentDaily.length} days`}>
          <div className="flex h-16 items-end gap-1" aria-hidden="true">
            {recentDaily.map((v, i) => (
              <span
                key={i}
                className="mg-bar min-h-[3px] flex-1 rounded-mg-xs"
                style={
                  {
                    height: `${Math.max(5, (v / Math.max(...recentDaily)) * 100)}%`,
                    background: v > 0 ? "var(--mg-heat-3)" : "var(--mg-track)",
                    "--mg-delay": `${i * 30}ms`,
                  } as CSSProperties
                }
              />
            ))}
          </div>
          <p className="mt-2 text-xs leading-[18px] text-mg-muted">Last {recentDaily.length} days</p>
        </div>
      )}

      <div className="mt-auto pt-8">
        {budgetCents !== null && ratio !== null ? (
          <>
            <div className="relative h-3 rounded-mg-sm bg-mg-track" role="img" aria-label={`${Math.round(ratio * 100)}% of the ${formatWhole(budgetCents)} budget spent`}>
              <div
                className={`mg-grow absolute inset-y-0 left-0 rounded-mg-sm ${over ? "bg-mg-danger" : "bg-mg-gold"}`}
                style={{ width: `${Math.min(100, ratio * 100)}%`, "--mg-delay": "300ms" } as CSSProperties}
              />
              {pace !== null && (
                <span
                  className="absolute -inset-y-1 w-0.5 rounded-full bg-mg-ink"
                  style={{ left: `calc(${pace * 100}% - 1px)` }}
                  aria-hidden="true"
                />
              )}
            </div>
            <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[13px] leading-[18px]">
              <p className="text-mg-ink-2">
                {Math.round(ratio * 100)}% of {formatWhole(budgetCents)}
              </p>
              <p className="text-mg-muted">
                {over ? `${formatWhole(totalCents - budgetCents)} over` : `${formatWhole(budgetCents - totalCents)} left`}
              </p>
            </div>
            {projectedCents !== null && (
              <p className="mt-3 border-t border-mg-border pt-3 text-[13px] leading-[18px] text-mg-muted">
                On pace for <span className="text-mg-ink">{formatWhole(projectedCents)}</span> by the end of {monthName}
                {daysLeft !== null && <> · {daysLeft} {daysLeft === 1 ? "day" : "days"} left</>}
              </p>
            )}
          </>
        ) : (
          <div className="border-t border-mg-border pt-4 text-[13px] leading-[18px] text-mg-muted">
            {projectedCents !== null && (
              <p className="mb-2">
                On pace for <span className="text-mg-ink">{formatCents(projectedCents)}</span> by the end of {monthName}.
              </p>
            )}
            <p>
              No budgets set.{" "}
              <Link href="/budgets/" className="mg-focus rounded-mg-xs text-mg-ink underline underline-offset-2">
                Add a monthly limit
              </Link>{" "}
              to see how you&apos;re pacing.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
