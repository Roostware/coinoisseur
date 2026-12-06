import type { CSSProperties } from "react";

/** The brand coin's engraving: the same C-and-bar mark as the logo, on a 28-unit grid. */
function Engraving() {
  return (
    <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth={1.3} strokeLinecap="round" aria-hidden="true">
      <circle cx="14" cy="14" r="9.5" strokeWidth={0.9} />
      <path d="M18.5 10.5A6 6 0 1 0 18.5 17.5" />
      <path d="M14 7.5v13" />
    </svg>
  );
}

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
            <Engraving />
          </span>
          <span className="mg-coin-face mg-coin-back">
            <Engraving />
          </span>
        </div>
      </div>
    </div>
  );
}

/** Small flat coin used as the roller on the "how it works" line. */
export function MiniCoin({ size = 24 }: { size?: number }) {
  return (
    <span
      className="grid place-items-center rounded-full bg-mg-gold text-mg-on-gold shadow-mg-glow"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 28 28" width={size * 0.7} height={size * 0.7} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round">
        <path d="M18.5 10.5A6 6 0 1 0 18.5 17.5" />
        <path d="M14 7.5v13" />
      </svg>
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
