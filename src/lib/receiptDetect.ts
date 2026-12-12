/**
 * Finds a receipt in a camera frame without any ML model or library. Two checks, tried in order:
 *
 * 1. A large, bright, roughly rectangular patch with printed marks on it, sitting on a darker
 *    surface (the easy case, and precise about the paper's edges).
 * 2. Failing that, the printed text itself: a compact region dense with small dark marks on a
 *    lighter ground. That still works on a white desk, a light table or in a hand, where the paper
 *    is not distinguishable from its surroundings by brightness alone.
 *
 * Both are cheap on a small copy of the frame, and the scanner only auto-captures once the same
 * region has held still and in focus for a moment. Everything here is pure so it can be tested.
 */

/** Width of the downscaled frame the scanner analyses; the height follows the aspect ratio. */
export const ANALYSIS_WIDTH = 256;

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
  /** A pixel counts as print when it is darker than this share of the paper's median brightness. */
  markRatio: 0.82,
} as const;

/** Averages integer-sized squares so the bright-patch check always works on about 128px across. */
function shrinkTo128(gray: Uint8Array, width: number, height: number): { gray: Uint8Array; width: number; height: number } {
  const f = Math.max(1, Math.floor(width / 128));
  if (f === 1) return { gray, width, height };
  const w = Math.floor(width / f);
  const h = Math.floor(height / f);
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let dy = 0; dy < f; dy++) for (let dx = 0; dx < f; dx++) sum += gray[(y * f + dy) * width + x * f + dx]!;
      out[y * w + x] = Math.round(sum / (f * f));
    }
  }
  return { gray: out, width: w, height: h };
}

/** Check 1: the largest bright, rectangular, printed patch. `gray` is about 128px across. */
function detectBrightPatch(gray: Uint8Array, width: number, height: number): Detection | null {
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
  // Print is judged against the paper's own brightness, so faint print under dim light still counts.
  const paperHist = new Array<number>(256).fill(0);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) if (label[y * width + x] === bestLabel) paperHist[gray[y * width + x]!]!++;
  }
  let seenPaper = 0;
  let median = 0;
  for (let t = 0; t < 256; t++) {
    seenPaper += paperHist[t]!;
    if (seenPaper * 2 >= bestArea) {
      median = t;
      break;
    }
  }
  let marks = 0;
  // The soft edge of the sheet is not print, so only look a couple of pixels inside it.
  for (let y = minY + 2; y <= maxY - 2; y++) {
    for (let x = rowMin[y]! + 2; x <= rowMax[y]! - 2; x++) if (gray[y * width + x]! < median * DETECT.markRatio) marks++;
  }
  const ink = Math.max((rowSpan - bestArea) / rowSpan, marks / rowSpan);
  if (ink < DETECT.minInk || ink > DETECT.maxInk) return null;

  return { box: { x: minX / width, y: minY / height, w: bw / width, h: bh / height }, coverage };
}

/** Check 2 tuning: the printed text itself, wherever it is. */
export const TEXT = {
  /** A mark is a thin stroke at least this much darker than the paper on both of its sides. */
  inkDelta: 30,
  /** The paper beside a stroke must be at least this bright: marks on a dark surface are texture. */
  minPaperBrightness: 80,
  /** How far to either side the "paper" is sampled, in analysis pixels (so strokes up to ~3px count). */
  strokeReach: 2,
  /** Block size in pixels (of the analysis frame) and the share of marks that makes a block "text". */
  block: 8,
  minBlockInk: 0.05,
  maxBlockInk: 0.6,
  minBlocks: 20,
  minCoverage: 0.08,
  maxCoverage: 0.95,
  minSide: 0.18,
  /** Share of the region's box that is text blocks. Print has gaps, but not that many. */
  minFill: 0.25,
  /** The paper extends past its print, so the outline is padded by this share of its size. */
  pad: 0.05,
} as const;

/** Check 2: finds the densest compact cluster of printed marks. */
function detectPrintedRegion(gray: Uint8Array, width: number, height: number): Detection | null {
  const B = TEXT.block;
  const K = TEXT.strokeReach;
  const bw = Math.floor(width / B);
  const bh = Math.floor(height / B);
  if (bw < 4 || bh < 4) return null;

  // A stroke pixel is darker than the pixels K away on both sides, horizontally or vertically. A
  // plain edge (bright on one side only) is not a stroke, so object outlines don't count as print.
  const ink = new Uint16Array(bw * bh);
  const lim = (v: number, hi: number) => (v < 0 ? 0 : v > hi ? hi : v);
  for (let y = 0; y < bh * B; y++) {
    for (let x = 0; x < bw * B; x++) {
      const g = gray[y * width + x]!;
      const l = gray[y * width + lim(x - K, width - 1)]!;
      const r = gray[y * width + lim(x + K, width - 1)]!;
      const u = gray[lim(y - K, height - 1) * width + x]!;
      const d = gray[lim(y + K, height - 1) * width + x]!;
      const horizontal = Math.min(l, r);
      const vertical = Math.min(u, d);
      const edge = Math.max(horizontal, vertical);
      const isStroke =
        (g + TEXT.inkDelta < horizontal && horizontal >= TEXT.minPaperBrightness) ||
        (g + TEXT.inkDelta < vertical && vertical >= TEXT.minPaperBrightness);
      if (isStroke && edge >= TEXT.minPaperBrightness) ink[Math.floor(y / B) * bw + Math.floor(x / B)]!++;
    }
  }

  const texty = new Uint8Array(bw * bh);
  for (let i = 0; i < texty.length; i++) {
    const d = ink[i]! / (B * B);
    texty[i] = d >= TEXT.minBlockInk && d <= TEXT.maxBlockInk ? 1 : 0;
  }

  // Join neighbouring text blocks (gaps between words and lines) by growing each one by a block.
  const grown = new Uint8Array(bw * bh);
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      if (!texty[y * bw + x]) continue;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && nx < bw && ny >= 0 && ny < bh) grown[ny * bw + nx] = 1;
        }
      }
    }
  }

  // The connected cluster holding the most text blocks.
  const seen = new Uint8Array(bw * bh);
  const stack: number[] = [];
  let best: { count: number; minX: number; maxX: number; minY: number; maxY: number } | null = null;
  for (let start = 0; start < grown.length; start++) {
    if (!grown[start] || seen[start]) continue;
    let count = 0;
    let minX = bw;
    let maxX = -1;
    let minY = bh;
    let maxY = -1;
    seen[start] = 1;
    stack.push(start);
    while (stack.length > 0) {
      const p = stack.pop()!;
      const x = p % bw;
      const y = (p - x) / bw;
      if (texty[p]) {
        count++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      for (const q of [x > 0 ? p - 1 : -1, x < bw - 1 ? p + 1 : -1, y > 0 ? p - bw : -1, y < bh - 1 ? p + bw : -1]) {
        if (q >= 0 && grown[q] && !seen[q]) {
          seen[q] = 1;
          stack.push(q);
        }
      }
    }
    if (!best || count > best.count) best = { count, minX, maxX, minY, maxY };
  }
  if (!best || best.count < TEXT.minBlocks) return null;

  const cols = best.maxX - best.minX + 1;
  const rows = best.maxY - best.minY + 1;
  const coverage = (cols * rows) / (bw * bh);
  if (coverage < TEXT.minCoverage || coverage > TEXT.maxCoverage) return null;
  if (cols / bw < TEXT.minSide || rows / bh < TEXT.minSide) return null;
  if (best.count / (cols * rows) < TEXT.minFill) return null;

  const px = cols * B * TEXT.pad;
  const py = rows * B * TEXT.pad;
  const x0 = Math.max(0, best.minX * B - px);
  const y0 = Math.max(0, best.minY * B - py);
  const x1 = Math.min(bw * B, (best.maxX + 1) * B + px);
  const y1 = Math.min(bh * B, (best.maxY + 1) * B + py);
  return { box: { x: x0 / (bw * B), y: y0 / (bh * B), w: (x1 - x0) / (bw * B), h: (y1 - y0) / (bh * B) }, coverage };
}

/**
 * Looks for the receipt in one RGBA frame (about ANALYSIS_WIDTH wide). Returns null when nothing
 * receipt-like is in view.
 */
export function detectReceipt(rgba: Uint8ClampedArray, width: number, height: number): Detection | null {
  const gray = toGray(rgba, width, height);
  const small = shrinkTo128(gray, width, height);
  return detectBrightPatch(small.gray, small.width, small.height) ?? detectPrintedRegion(gray, width, height);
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

/**
 * Mean absolute brightness change between two frames of the same size, inside `box`. Compared as
 * 4x4 block averages so ordinary sensor noise doesn't register, but a shift of the print does.
 */
export function motion(a: Uint8Array, b: Uint8Array, width: number, height: number, box: Box): number {
  const B = 4;
  const x0 = Math.max(0, Math.floor((box.x * width) / B));
  const x1 = Math.min(Math.floor(width / B), Math.ceil(((box.x + box.w) * width) / B));
  const y0 = Math.max(0, Math.floor((box.y * height) / B));
  const y1 = Math.min(Math.floor(height / B), Math.ceil(((box.y + box.h) * height) / B));
  let sum = 0;
  let n = 0;
  for (let by = y0; by < y1; by++) {
    for (let bx = x0; bx < x1; bx++) {
      let sa = 0;
      let sb = 0;
      for (let dy = 0; dy < B; dy++) {
        const row = (by * B + dy) * width + bx * B;
        for (let dx = 0; dx < B; dx++) {
          sa += a[row + dx]!;
          sb += b[row + dx]!;
        }
      }
      sum += Math.abs(sa - sb) / (B * B);
      n++;
    }
  }
  return n === 0 ? 0 : sum / n;
}

/** Above this mean change between consecutive analysis frames the picture is still moving. */
export const MAX_MOTION = 5;

/**
 * Decides when it is safe to take the shot: the picture has stopped moving and the focus has
 * settled (sharpness is no longer climbing). Fed one sample per analysis tick while a receipt is
 * steadily in view.
 */
export class ShotGate {
  required: number;
  private good = 0;
  private best = 0;
  private prev = 0;
  constructor(required = 3) {
    this.required = required;
  }
  /** Returns true once enough consecutive samples were still and crisp. */
  push(motionValue: number, sharp: number): boolean {
    if (motionValue > MAX_MOTION) {
      this.reset();
      return false;
    }
    this.best = Math.max(this.best, sharp);
    // Crisp: above the floor, close to the best seen, and level with the previous sample, i.e.
    // the lens is no longer still hunting.
    const crisp = sharp >= MIN_SHARPNESS && sharp >= this.best * 0.85;
    const level = this.prev === 0 || Math.abs(sharp - this.prev) <= 0.15 * Math.max(sharp, this.prev);
    this.prev = sharp;
    if (!crisp) this.good = 0;
    else if (level) this.good++;
    else this.good = 1;
    return this.good >= this.required;
  }
  /** True when the picture is not moving, whatever its focus. */
  still(motionValue: number): boolean {
    return motionValue <= MAX_MOTION;
  }
  reset() {
    this.good = 0;
    this.best = 0;
    this.prev = 0;
  }
}
