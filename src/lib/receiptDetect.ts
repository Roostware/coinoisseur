/**
 * Finds a receipt in a camera frame without any ML model or library: a receipt is a large, bright,
 * roughly rectangular patch with printed marks on it, sitting on a darker surface. That is cheap
 * to check on a tiny copy of the frame, and the scanner only auto-captures once the same patch has
 * held still and in focus for a moment. Everything here is pure so it can be unit tested.
 */

/** Width of the downscaled frame the scanner analyses; the height follows the aspect ratio. */
export const ANALYSIS_WIDTH = 128;

/** A box in 0..1 coordinates of the frame. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Detection {
  box: Box;
  /** Share of the frame the receipt covers. */
  coverage: number;
}

/** Perceived brightness (0..255) per pixel from RGBA data. */
export function toGray(rgba: Uint8ClampedArray, width: number, height: number): Uint8Array {
  const gray = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    gray[i] = (77 * rgba[p]! + 150 * rgba[p + 1]! + 29 * rgba[p + 2]!) >> 8;
  }
  return gray;
}

/** Otsu's method: the brightness that best splits the frame into "dark" and "bright". */
function otsu(gray: Uint8Array): { threshold: number; separation: number } {
  const hist = new Array<number>(256).fill(0);
  for (const g of gray) hist[g]!++;
  const total = gray.length;
  let sumAll = 0;
  for (let t = 0; t < 256; t++) sumAll += t * hist[t]!;
  let w0 = 0;
  let sum0 = 0;
  let best = -1;
  let threshold = 127;
  let mean0 = 0;
  let mean1 = 0;
  for (let t = 0; t < 256; t++) {
    w0 += hist[t]!;
    if (w0 === 0) continue;
    const w1 = total - w0;
    if (w1 === 0) break;
    sum0 += t * hist[t]!;
    const m0 = sum0 / w0;
    const m1 = (sumAll - sum0) / w1;
    const between = w0 * w1 * (m0 - m1) * (m0 - m1);
    if (between > best) {
      best = between;
      threshold = t;
      mean0 = m0;
      mean1 = m1;
    }
  }
  return { threshold, separation: mean1 - mean0 };
}

/** The tuning knobs, in one place so tests and tweaks are easy. */
export const DETECT = {
  /** The bright patch must be at least this much brighter than the rest of the frame. */
  minContrast: 28,
  minCoverage: 0.1,
  maxCoverage: 0.92,
  /** Smallest side of the patch, as a share of the frame side. */
  minSide: 0.2,
  /** How well the patch fills its bounding box (a tilted or ragged shape scores lower). */
  minRectangularity: 0.72,
  /** Share of the patch that is dark marks. A blank sheet has none; a dark blob has a lot. */
  minInk: 0.012,
  maxInk: 0.55,
} as const;

/**
 * Looks for the receipt in one RGBA frame (already downscaled to about ANALYSIS_WIDTH wide).
 * Returns null when nothing receipt-like is in view.
 */
export function detectReceipt(rgba: Uint8ClampedArray, width: number, height: number): Detection | null {
  const gray = toGray(rgba, width, height);
  const { threshold, separation } = otsu(gray);
  if (separation < DETECT.minContrast) return null;

  // Largest connected patch of bright pixels.
  const label = new Int32Array(width * height); // 0 = unlabelled / dark
  const stack: number[] = [];
  let bestLabel = 0;
  let bestArea = 0;
  let next = 0;
  for (let start = 0; start < gray.length; start++) {
    if (gray[start]! <= threshold || label[start] !== 0) continue;
    next++;
    let area = 0;
    label[start] = next;
    stack.push(start);
    while (stack.length > 0) {
      const p = stack.pop()!;
      area++;
      const x = p % width;
      const neighbours = [x > 0 ? p - 1 : -1, x < width - 1 ? p + 1 : -1, p >= width ? p - width : -1, p + width < gray.length ? p + width : -1];
      for (const q of neighbours) {
        if (q >= 0 && label[q] === 0 && gray[q]! > threshold) {
          label[q] = next;
          stack.push(q);
        }
      }
    }
    if (area > bestArea) {
      bestArea = area;
      bestLabel = next;
    }
  }
  if (bestLabel === 0) return null;

  // Bounding box, and how much of each row and column the patch spans (holes from text count as spanned).
  let minX = width;
  let maxX = -1;
  let minY = height;
  let maxY = -1;
  const rowMin = new Int32Array(height).fill(width);
  const rowMax = new Int32Array(height).fill(-1);
  const colMin = new Int32Array(width).fill(height);
  const colMax = new Int32Array(width).fill(-1);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (label[y * width + x] !== bestLabel) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (x < rowMin[y]!) rowMin[y] = x;
      if (x > rowMax[y]!) rowMax[y] = x;
      if (y < colMin[x]!) colMin[x] = y;
      if (y > colMax[x]!) colMax[x] = y;
    }
  }
  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  const boxArea = bw * bh;
  let rowSpan = 0;
  for (let y = minY; y <= maxY; y++) rowSpan += rowMax[y]! >= 0 ? rowMax[y]! - rowMin[y]! + 1 : 0;
  let colSpan = 0;
  for (let x = minX; x <= maxX; x++) colSpan += colMax[x]! >= 0 ? colMax[x]! - colMin[x]! + 1 : 0;

  const coverage = boxArea / (width * height);
  if (coverage < DETECT.minCoverage || coverage > DETECT.maxCoverage) return null;
  if (bw / width < DETECT.minSide || bh / height < DETECT.minSide) return null;
  // A bright table or wall that fills the whole frame is not a receipt.
  if (bw >= width - 1 && bh >= height - 1) return null;
  if (Math.min(rowSpan, colSpan) / boxArea < DETECT.minRectangularity) return null;
  const ink = (rowSpan - bestArea) / rowSpan;
  if (ink < DETECT.minInk || ink > DETECT.maxInk) return null;

  return { box: { x: minX / width, y: minY / height, w: bw / width, h: bh / height }, coverage };
}

/**
 * Variance of the Laplacian over a region: high when edges (print) are crisp, low when the frame
 * is blurred or out of focus. `gray` is a full grayscale frame.
 */
export function sharpness(gray: Uint8Array, width: number, height: number, box: Box): number {
  const x0 = Math.max(1, Math.floor(box.x * width));
  const x1 = Math.min(width - 2, Math.ceil((box.x + box.w) * width));
  const y0 = Math.max(1, Math.floor(box.y * height));
  const y1 = Math.min(height - 2, Math.ceil((box.y + box.h) * height));
  let sum = 0;
  let sumSq = 0;
  let n = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = y * width + x;
      const lap = 4 * gray[i]! - gray[i - 1]! - gray[i + 1]! - gray[i - width]! - gray[i + width]!;
      sum += lap;
      sumSq += lap * lap;
      n++;
    }
  }
  if (n === 0) return 0;
  const mean = sum / n;
  return sumSq / n - mean * mean;
}

/** Below this (measured on a 320px-wide copy) the frame is too soft to read reliably. */
export const MIN_SHARPNESS = 40;

/**
 * Counts how many frames in a row the receipt has been in roughly the same place. Auto-capture
 * fires when the count reaches `required`, so a receipt that is still being moved into frame,
 * or a phone that is still swinging, never triggers a shot.
 */
export class StabilityTracker {
  readonly required: number;
  private readonly tolerance: { centre: number; size: number };
  private anchor: Box | null = null;
  private run = 0;

  constructor(required = 7, tolerance = { centre: 0.05, size: 0.07 }) {
    this.required = required;
    this.tolerance = tolerance;
  }

  /** Feed the latest detection (or null); returns progress from 0 to 1. */
  push(detection: Detection | null): number {
    if (!detection) {
      // One missed frame is forgiven so a flicker doesn't restart the count.
      this.run = Math.max(0, this.run - 2);
      if (this.run === 0) this.anchor = null;
      return this.progress;
    }
    const b = detection.box;
    if (this.anchor && this.consistent(this.anchor, b)) {
      this.run = Math.min(this.required, this.run + 1);
      // Follow slow drift, so a slowly moving hand doesn't fall outside the tolerance.
      this.anchor = {
        x: (this.anchor.x * 3 + b.x) / 4,
        y: (this.anchor.y * 3 + b.y) / 4,
        w: (this.anchor.w * 3 + b.w) / 4,
        h: (this.anchor.h * 3 + b.h) / 4,
      };
    } else {
      this.anchor = b;
      this.run = 1;
    }
    return this.progress;
  }

  get progress(): number {
    return this.run / this.required;
  }

  get ready(): boolean {
    return this.run >= this.required;
  }

  reset(): void {
    this.anchor = null;
    this.run = 0;
  }

  private consistent(a: Box, b: Box): boolean {
    const dx = Math.abs(a.x + a.w / 2 - (b.x + b.w / 2));
    const dy = Math.abs(a.y + a.h / 2 - (b.y + b.h / 2));
    return (
      dx <= this.tolerance.centre &&
      dy <= this.tolerance.centre &&
      Math.abs(a.w - b.w) <= this.tolerance.size &&
      Math.abs(a.h - b.h) <= this.tolerance.size
    );
  }
}
