import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { detectReceipt, MIN_SHARPNESS, sharpness, StabilityTracker, toGray, type Detection } from "./receiptDetect.ts";

/** A synthetic camera frame: a gray surface with shapes drawn on it. */
class Frame {
  readonly data: Uint8ClampedArray;
  readonly width: number;
  readonly height: number;
  constructor(width: number, height: number, bg: number) {
    this.width = width;
    this.height = height;
    this.data = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < width * height; i++) this.set(i, bg);
  }

  private set(i: number, v: number) {
    this.data.set([v, v, v, 255], i * 4);
  }

  /** Fills a rectangle (optionally rotated about its centre by `deg`). */
  rect(x: number, y: number, w: number, h: number, value: number, deg = 0) {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const a = (-deg * Math.PI) / 180;
    for (let py = 0; py < this.height; py++) {
      for (let px = 0; px < this.width; px++) {
        const dx = px - cx;
        const dy = py - cy;
        const rx = dx * Math.cos(a) - dy * Math.sin(a);
        const ry = dx * Math.sin(a) + dy * Math.cos(a);
        if (Math.abs(rx) <= w / 2 && Math.abs(ry) <= h / 2) this.set(py * this.width + px, value);
      }
    }
    return this;
  }

  /** Printed lines across 60% of a (non-rotated) rectangle: one dark row in every five. */
  text(x: number, y: number, w: number, h: number, value = 40) {
    for (let py = Math.ceil(y + 2); py < y + h - 2; py += 5) {
      for (let px = Math.floor(x + w * 0.2); px < x + w * 0.8; px++) this.set(py * this.width + px, value);
    }
    return this;
  }
}

/** A receipt-like scene: bright printed sheet on a darker table. */
function receiptScene(w = 128, h = 96, box = { x: 34, y: 6, w: 60, h: 84 }) {
  return new Frame(w, h, 55).rect(box.x, box.y, box.w, box.h, 215).text(box.x, box.y, box.w, box.h);
}

const detect = (f: Frame) => detectReceipt(f.data, f.width, f.height);

describe("detectReceipt", () => {
  it("finds a printed sheet on a darker surface and boxes it", () => {
    const d = detect(receiptScene());
    assert.ok(d);
    assert.ok(Math.abs(d.box.x - 34 / 128) < 0.03, `x ${d.box.x}`);
    assert.ok(Math.abs(d.box.y - 6 / 96) < 0.03, `y ${d.box.y}`);
    assert.ok(Math.abs(d.box.w - 60 / 128) < 0.03, `w ${d.box.w}`);
    assert.ok(Math.abs(d.box.h - 84 / 96) < 0.03, `h ${d.box.h}`);
  });

  it("works for a portrait frame, as on a phone", () => {
    assert.ok(detect(receiptScene(96, 128, { x: 12, y: 10, w: 70, h: 108 })));
  });

  it("tolerates a receipt tilted by about ten degrees", () => {
    const f = new Frame(128, 96, 55).rect(34, 6, 60, 84, 215, 10);
    // Add the print by drawing the lines before rotation is complicated, so mark the middle instead.
    f.text(44, 20, 40, 50);
    assert.ok(detect(f));
  });

  it("ignores a blank sheet (no printing on it)", () => {
    assert.equal(detect(new Frame(128, 96, 55).rect(34, 6, 60, 84, 215)), null);
  });

  it("ignores a low-contrast scene", () => {
    assert.equal(detect(new Frame(128, 96, 150).rect(34, 6, 60, 84, 172).text(34, 6, 60, 84, 140)), null);
  });

  it("ignores a plain wall, a bright table and darkness", () => {
    assert.equal(detect(new Frame(128, 96, 200)), null);
    assert.equal(detect(new Frame(128, 96, 10)), null);
    // A bright table that fills the whole frame, with a dark object on it.
    assert.equal(detect(new Frame(128, 96, 220).rect(50, 30, 30, 30, 40)), null);
  });

  it("ignores things that are too small or too thin to be the receipt", () => {
    assert.equal(detect(receiptScene(128, 96, { x: 50, y: 40, w: 22, h: 24 })), null);
    assert.equal(detect(receiptScene(128, 96, { x: 60, y: 4, w: 14, h: 88 })), null);
  });

  it("ignores an irregular bright shape that isn't a rectangle", () => {
    const f = new Frame(128, 96, 55).rect(20, 8, 24, 80, 215).rect(20, 64, 88, 24, 215);
    f.text(20, 8, 24, 80).text(20, 64, 88, 24);
    assert.equal(detect(f), null);
  });
});

describe("StabilityTracker", () => {
  const at = (x: number, y = 0.1): Detection => ({ box: { x, y, w: 0.4, h: 0.7 }, coverage: 0.28 });

  it("becomes ready after enough consistent frames", () => {
    const t = new StabilityTracker(5);
    for (let i = 0; i < 4; i++) {
      t.push(at(0.3 + i * 0.002));
      assert.equal(t.ready, false);
    }
    t.push(at(0.31));
    assert.equal(t.ready, true);
    assert.equal(t.progress, 1);
  });

  it("starts over when the receipt jumps or moves a lot", () => {
    const t = new StabilityTracker(5);
    for (let i = 0; i < 4; i++) t.push(at(0.3));
    t.push(at(0.5));
    assert.equal(t.progress, 1 / 5);
    assert.equal(t.ready, false);
  });

  it("never fires while the receipt keeps moving", () => {
    const t = new StabilityTracker(5);
    for (let i = 0; i < 40; i++) t.push(at(0.1 + (i % 2) * 0.2));
    assert.equal(t.ready, false);
  });

  it("forgives a single missed frame but not a long gap", () => {
    const t = new StabilityTracker(6);
    for (let i = 0; i < 4; i++) t.push(at(0.3));
    t.push(null);
    assert.ok(t.progress > 0);
    t.push(at(0.3));
    t.push(at(0.3));
    assert.equal(t.ready, false);
    for (let i = 0; i < 4; i++) t.push(null);
    assert.equal(t.progress, 0);
  });

  it("can be reset after a capture", () => {
    const t = new StabilityTracker(2);
    t.push(at(0.3));
    t.push(at(0.3));
    assert.equal(t.ready, true);
    t.reset();
    assert.equal(t.progress, 0);
  });
});

describe("sharpness", () => {
  const W = 320;
  const H = 240;
  /** Crisp "print": short strokes in a deterministic pattern on a bright sheet. */
  function printed(): Uint8Array {
    const g = new Uint8Array(W * H).fill(215);
    for (let y = 20; y < H - 20; y++) {
      if (y % 9 > 3) continue;
      for (let x = 30; x < W - 30; x++) if ((x * 7 + y * 3) % 11 < 6) g[y * W + x] = 40;
    }
    return g;
  }
  function blur(src: Uint8Array, passes: number): Uint8Array {
    let cur = src;
    for (let n = 0; n < passes; n++) {
      const out = new Uint8Array(cur);
      for (let y = 1; y < H - 1; y++) {
        for (let x = 1; x < W - 1; x++) {
          let s = 0;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += cur[(y + dy) * W + x + dx]!;
          out[y * W + x] = Math.round(s / 9);
        }
      }
      cur = out;
    }
    return cur;
  }
  const whole = { x: 0, y: 0, w: 1, h: 1 };

  it("scores crisp print well above the threshold and a blurred frame below it", () => {
    const sharp = sharpness(printed(), W, H, whole);
    const soft = sharpness(blur(printed(), 8), W, H, whole); // about as soft as an out-of-focus shot
    assert.ok(sharp > MIN_SHARPNESS * 10, `sharp ${sharp}`);
    assert.ok(soft < MIN_SHARPNESS, `blurred ${soft}`);
  });

  it("scores a flat region as zero", () => {
    assert.equal(sharpness(new Uint8Array(W * H).fill(128), W, H, whole), 0);
  });

  it("toGray weights green most", () => {
    const g = toGray(new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255]), 3, 1);
    assert.ok(g[1]! > g[0]! && g[0]! > g[2]!);
  });
});
