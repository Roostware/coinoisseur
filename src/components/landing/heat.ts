/** Heatmap cell classes, from no spending to the busiest day. */
export const HEAT_CLASSES = ["bg-mg-heat-0", "bg-mg-heat-1", "bg-mg-heat-2", "bg-mg-heat-3", "bg-mg-heat-4"];

/**
 * A deterministic spread of busy and quiet days (same output on every build), so the
 * statically exported page never changes between deploys. `phase` shifts the pattern.
 */
export function heatLevels(weeks: number, phase = 0): number[] {
  return Array.from({ length: weeks * 7 }, (_, i) => {
    const week = Math.floor(i / 7);
    const day = i % 7;
    const wave = Math.sin(week * 0.9 + day * 0.4 + phase) + Math.cos(i * 1.7 + phase);
    const level = Math.round(((wave + 2) / 4) * 4 + (day >= 5 ? 0.6 : 0));
    return Math.max(0, Math.min(4, level));
  });
}

/**
 * The same levels grouped into columns of seven days. Animating one wrapper per column
 * (14 or 15 of them) is far cheaper than animating every one of ~100 cells.
 */
export function heatColumns(weeks: number, phase = 0): number[][] {
  const levels = heatLevels(weeks, phase);
  return Array.from({ length: weeks }, (_, w) => levels.slice(w * 7, w * 7 + 7));
}
