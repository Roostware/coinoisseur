"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import type { CategorySpend } from "../../../shared/types";
import { formatCents } from "@/lib/format";
import { AlertIcon, ArrowRightIcon } from "@/components/landing/Icons";

/**
 * 6px meters on a track, one per category that has a monthly limit. The thin tick marks where an even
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
      <div className="py-6 text-sm leading-5 text-mg-ink-2">
        <p>No budgets yet. Set a monthly limit for a category and its meter shows up here.</p>
        <Link href="/budgets/" className="mg-btn mg-btn-ghost mt-4">
          Set a budget
          <ArrowRightIcon size={16} />
        </Link>
      </div>
    );
  }

  return (
    <ul className="space-y-1">
      {rows.map((c, i) => {
        const limit = c.monthlyLimitCents!;
        const ratio = c.spentCents / limit;
        const over = ratio > 1;
        const id = c.categoryId ?? "none";
        return (
          <li key={id}>
            <button
              type="button"
              aria-pressed={selected === id}
              onClick={() => onSelect(selected === id ? null : id)}
              className={`mg-focus mg-row block w-full rounded-mg-sm border px-3 py-2.5 text-left ${
                selected === id ? "border-mg-ring bg-mg-wash" : "border-transparent"
              }`}
            >
              <span className="flex items-baseline justify-between gap-3 text-sm leading-5">
                <span className="flex min-w-0 items-center gap-2 text-mg-ink">
                  <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: c.color }} aria-hidden="true" />
                  <span className="truncate">{c.name}</span>
                </span>
                <span className="shrink-0 text-[13px] tabular-nums text-mg-muted">
                  {formatCents(c.spentCents)} of {formatCents(limit)}
                </span>
              </span>
              <span className="relative mt-2 block h-1.5 rounded-mg-xs bg-mg-track">
                <span
                  className={`mg-grow absolute inset-y-0 left-0 block rounded-mg-xs ${over ? "bg-mg-danger" : "bg-mg-gold"}`}
                  style={{ width: `${Math.min(100, ratio * 100)}%`, "--mg-delay": `${i * 90}ms` } as CSSProperties}
                />
                {paceFraction !== null && (
                  <span
                    className="absolute -inset-y-[3px] block w-0.5 rounded-full bg-mg-ink-2"
                    style={{ left: `calc(${paceFraction * 100}% - 1px)` }}
                    aria-hidden="true"
                  />
                )}
              </span>
              <span className="mt-1.5 flex items-center gap-1.5 text-xs leading-[18px] text-mg-muted">
                {over ? (
                  <>
                    <AlertIcon size={14} />
                    Over by {formatCents(c.spentCents - limit)}
                  </>
                ) : (
                  <>{formatCents(limit - c.spentCents)} left</>
                )}
              </span>
            </button>
          </li>
        );
      })}
      {paceFraction !== null && (
        <li className="flex items-center gap-2 px-3 pt-2 text-xs leading-[18px] text-mg-muted">
          <span className="h-3 w-0.5 rounded-full bg-mg-ink-2" aria-hidden="true" />
          Where an even pace would be today
        </li>
      )}
    </ul>
  );
}
