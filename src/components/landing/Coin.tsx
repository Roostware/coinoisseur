import type { CSSProperties } from "react";
import { CoinMark } from "./CoinMark";

// Seven 1px layers stacked between the two faces give the coin a visible edge when it turns.
const EDGE = [-3, -2, -1, 0, 1, 2, 3];

/**
 * A gold coin that turns slowly in 3D, with a soft sheen that passes over it now and then.
 * Pure CSS (see `.mg-coin` in globals.css). With reduced motion it holds still at a slight angle.
 */
export function Coin({ size = 128 }: { size?: number }) {
  return (
    <div className="mg-coin" style={{ "--coin": `${size}px` } as CSSProperties} aria-hidden="true">
      <div className="mg-coin-bob">
        <div className="mg-coin-spin">
          {EDGE.map((z) => (
            <span key={z} className="mg-coin-layer" style={{ transform: `translateZ(${z}px)` }} />
          ))}
          <span className="mg-coin-face mg-coin-front">
            <CoinMark />
          </span>
          <span className="mg-coin-face mg-coin-back">
            <CoinMark />
          </span>
        </div>
      </div>
    </div>
  );
}

/** Small flat coin, used on the belt under the hero. */
export function MiniCoin({ size = 24 }: { size?: number }) {
  return (
    <span
      className="grid place-items-center rounded-full bg-mg-gold text-mg-on-gold"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <CoinMark className="w-[62%]" />
    </span>
  );
}

/** A four-point sparkle, for a little twinkle near the coin. */
export function Sparkle({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 12 12" className={`mg-sparkle text-mg-gold ${className}`} style={style} aria-hidden="true">
      <path d="M6 0c.4 3.2 2.8 5.6 6 6-3.2.4-5.6 2.8-6 6-.4-3.2-2.8-5.6-6-6 3.2-.4 5.6-2.8 6-6Z" fill="currentColor" />
    </svg>
  );
}
