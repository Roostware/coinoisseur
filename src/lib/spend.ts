import type { ReceiptSummary } from "../../shared/types";

/** Receipts that contribute to spending: they have a total and a purchase date (same rule as the API summary). */
export function isSpend(r: ReceiptSummary): r is ReceiptSummary & { totalCents: number; purchaseDate: string } {
  return r.totalCents !== null && r.purchaseDate !== null;
}

/** A category id, "none" for uncategorized, or null for no filter. */
export type CategoryFilter = string | null;

export function matches(r: ReceiptSummary, category: CategoryFilter, day: string | null): boolean {
  if (category !== null && (r.categoryId ?? "none") !== category) return false;
  if (day !== null && r.purchaseDate !== day) return false;
  return true;
}

export function daysInMonth(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(y!, m!, 0).getDate();
}

export function dayKey(month: string, day: number): string {
  return `${month}-${String(day).padStart(2, "0")}`;
}

/** Cents spent on each day of the month (index 0 = the 1st). */
export function dailyTotals(receipts: ReceiptSummary[], month: string, category: CategoryFilter = null): number[] {
  const out = new Array<number>(daysInMonth(month)).fill(0);
  for (const r of receipts) {
    if (!isSpend(r) || !r.purchaseDate.startsWith(month) || !matches(r, category, null)) continue;
    const d = Number(r.purchaseDate.slice(8, 10));
    if (d >= 1 && d <= out.length) out[d - 1]! += r.totalCents;
  }
  return out;
}

/** Receipts per day for the month (index 0 = the 1st). */
export function dailyCounts(receipts: ReceiptSummary[], month: string, category: CategoryFilter = null): number[] {
  const out = new Array<number>(daysInMonth(month)).fill(0);
  for (const r of receipts) {
    if (!isSpend(r) || !r.purchaseDate.startsWith(month) || !matches(r, category, null)) continue;
    const d = Number(r.purchaseDate.slice(8, 10));
    if (d >= 1 && d <= out.length) out[d - 1]! += 1;
  }
  return out;
}

export function cumulative(daily: number[]): number[] {
  let sum = 0;
  return daily.map((v) => (sum += v));
}

/** 0..4 heat level from rank among the non-zero days, so one big purchase does not wash out the rest. */
export function heatLevels(values: number[]): number[] {
  const sorted = values.filter((v) => v > 0).sort((a, b) => a - b);
  return values.map((v) => {
    if (v <= 0) return 0;
    if (sorted.length === 1) return 4;
    // The lowest index of a value keeps ties on one level.
    const rank = sorted.indexOf(v);
    return 1 + Math.min(3, Math.floor((rank / sorted.length) * 4));
  });
}

/** A "nice" axis ceiling and step (both in cents) so gridlines land on round dollar amounts. */
export function niceScale(maxCents: number, ticks = 4): { max: number; step: number } {
  const maxDollars = Math.max(maxCents / 100, 1);
  const rough = maxDollars / ticks;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const f = rough / pow;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * pow;
  return { max: Math.ceil(maxDollars / step) * step * 100, step: step * 100 };
}

export function greeting(hour = new Date().getHours()): string {
  if (hour < 5) return "Up late";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function firstName(name: string | null, email: string | null): string | null {
  const source = name?.trim() || email?.split("@")[0] || "";
  const first = source.split(/[\s._-]+/)[0] ?? "";
  return first ? first.charAt(0).toUpperCase() + first.slice(1) : null;
}
