import type { ReactNode } from "react";

/**
 * Two states stacked in one grid cell, so the cell is as large as the larger state and
 * nothing shifts when they trade places. The hero demo loop (see `.mg-swap` in globals.css)
 * fades `before` out and `after` in at the given step of the loop. Without motion, or
 * before the loop starts, only the final (`after`) state shows.
 */
export type SwapStep = "a" | "b" | "c" | "d" | "e";

export function Swap({
  step,
  before,
  after,
  className = "",
  px = false,
}: {
  step: SwapStep;
  before: ReactNode;
  after: ReactNode;
  className?: string;
  /** Mark as text the hero animation's pixels land on (see heroScan.ts). */
  px?: boolean;
}) {
  return (
    <span className={`mg-swap mg-swap-${step} ${className}`} data-px={px ? "text" : undefined}>
      <span className="mg-swap-before">{before}</span>
      <span className="mg-swap-after">{after}</span>
    </span>
  );
}

/** A placeholder bar standing in for text that has not been read yet. */
export function Skeleton({ width }: { width: string }) {
  return (
    <span className="flex h-[18px] items-center" aria-hidden="true">
      <span className="h-2.5 rounded-mg-xs bg-mg-track" style={{ width }} />
    </span>
  );
}
