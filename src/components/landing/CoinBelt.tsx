import type { CSSProperties } from "react";
import { MiniCoin } from "./Coin";
import { Scene } from "./Scene";

/**
 * "Receipt in, coin out": a slow strip under the hero where receipts drift in from the left,
 * pass a gold gate in the middle and come out the other side as coins. It says what the product
 * does in one glance and fills the space under the hero. Only transform and opacity animate, so
 * it stays on the compositor, and it pauses while offscreen. With reduced motion it holds still:
 * the first few items are receipts, the rest are coins.
 */

const ITEMS = [0, 1, 2, 3, 4, 5];

function Receipt() {
  return (
    <span className="mg-belt-receipt">
      <span className="flex h-[34px] w-[26px] flex-col gap-[3px] rounded-mg-xs border border-mg-border-strong bg-mg-raised px-[4px] pt-[5px]">
        <span className="h-[2px] w-3/4 rounded-full bg-mg-ink-2/60" />
        <span className="h-[2px] w-full rounded-full bg-mg-track" />
        <span className="h-[2px] w-full rounded-full bg-mg-track" />
        <span className="h-[2px] w-1/2 rounded-full bg-mg-track" />
      </span>
    </span>
  );
}

export function CoinBelt() {
  return (
    <section className="mx-auto w-full max-w-[1120px] px-6 pb-4 sm:px-8" aria-hidden="true">
      <Scene pause className="relative h-[104px] overflow-hidden rounded-mg-md border border-mg-border bg-mg-surface shadow-mg-card">
        {/* The line the items travel along */}
        <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-mg-border-strong" />

        {ITEMS.map((n) => (
          <div
            key={n}
            className="mg-belt-item"
            style={{ "--n": n } as CSSProperties}
            data-late={n >= 3 ? "" : undefined}
          >
            <Receipt />
            <span className="mg-belt-coin">
              <MiniCoin size={32} />
            </span>
          </div>
        ))}

        {/* The gate where a receipt becomes a coin */}
        <div className="mg-belt-gate" />

        {/* Edge fades, then the two labels on top of them */}
        <div
          className="absolute inset-y-0 left-0 z-10 flex w-40 items-center pl-6"
          style={{ background: "linear-gradient(90deg, var(--mg-surface) 45%, transparent)" }}
        >
          <span className="text-xs font-medium uppercase leading-4 tracking-[0.06em] text-mg-label">Receipts in</span>
        </div>
        <div
          className="absolute inset-y-0 right-0 z-10 flex w-40 items-center justify-end pr-6"
          style={{ background: "linear-gradient(270deg, var(--mg-surface) 45%, transparent)" }}
        >
          <span className="text-xs font-medium uppercase leading-4 tracking-[0.06em] text-mg-label">Budget out</span>
        </div>
      </Scene>
    </section>
  );
}
