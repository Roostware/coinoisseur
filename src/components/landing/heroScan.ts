/**
 * Hero animation engine: a paper receipt is scanned, dissolves into pixels that flicker into
 * binary, and the pixels reassemble as the dashboard beside it.
 *
 * Why it is cheap: the whole timeline lives in the vertex shader as a function of one number
 * (`uT`). The CPU builds the particle buffer once per play, then each frame only sets two
 * uniforms and issues one draw call. Nothing is allocated per frame and no DOM is touched
 * except one `clip-path` on the paper canvas while the scan line moves. The loop stops itself
 * when the animation ends or the hero leaves the screen.
 *
 * The final formation is not hand-drawn: it is sampled from the real dashboard's layout. Elements
 * tagged `data-px="fill"` (bars, heat cells) contribute their colored area and `data-px="text"`
 * elements contribute a thin strip, so it stays aligned at every screen size. Positions come from
 * offsetLeft/offsetTop, which ignore the CSS transforms the page's entrance animations are
 * still applying while this reads them.
 */

export const PAD = 16; // the canvas layer extends this far past the stage on every side (CSS px)

const T = {
  scanA: 1.2, // scan line starts moving, after about 0.7s of just reading the receipt
  scanB: 2.8, // and reaches the bottom of the paper
  flyAt: 3.3, // first pixels head for the dashboard
  flySpread: 0.7, // the rest follow over this long, top of the dashboard first
  flyDur: 0.95, // each pixel's trip
  fadeA: 4.8, // the real dashboard fades in while the pixels fade out
  end: 5.45, // all done, loop stops
} as const;

type RGB = [number, number, number];

const PAPER = "#ece7da";
const INK = "#2b2d33";
const MONO = 'ui-monospace, "SFMono-Regular", Menlo, Consolas, "Liberation Mono", monospace';

export interface HeroScanOptions {
  stage: HTMLElement; // positioned element wrapping the dashboard
  gl: HTMLCanvasElement; // covers the stage plus PAD on every side
  paper: HTMLCanvasElement; // same layer, sized and placed by this module
  onStart(): void;
  onDone(): void; // the real dashboard may fade in
  onFail(): void; // too slow, context lost: show the finished state now
}

export interface HeroScan {
  play(): boolean;
  setVisible(visible: boolean): void;
  destroy(): void;
}

const VERT = `#version 300 es
precision highp float;
in vec2 aStart;
in vec2 aEnd;
in vec4 aR;   // seed (negative: an extra pixel, never a digit), curve, jitter, stagger
in vec3 aC0;  // color on the paper
in vec3 aC1;  // color in the dashboard
in vec2 aS;   // size on the paper, size in the dashboard (CSS px)
uniform vec2 uRes;
uniform float uT, uDpr, uFade;
uniform vec4 uScan; // scanA, scanB, paperTop, paperHeight
uniform vec3 uFly;  // flyAt, flySpread, flyDur
out vec4 vCol;
out float vGl;
flat out float vId;
float h(float n) { return fract(sin(n * 91.345) * 47453.5453); }
void main() {
  float seed = abs(aR.x);
  float extra = step(aR.x, 0.0);
  float yRel = clamp((aStart.y - uScan.z) / uScan.w, 0.0, 1.0);
  float tb = uScan.x + (uScan.y - uScan.x) * yRel + aR.z * 0.12; // the scan line reaches this pixel
  float since = uT - tb;
  float tf = uFly.x + aR.w * uFly.y;
  float dur = uFly.z * (0.85 + 0.3 * h(seed + 3.0));
  float u = clamp((uT - tf) / dur, 0.0, 1.0);
  float e = u < 0.5 ? 4.0 * u * u * u : 1.0 - pow(-2.0 * u + 2.0, 3.0) / 2.0;
  float v = clamp(since / 0.45, 0.0, 1.0);

  vec2 p0 = aStart + vec2(h(seed + 1.0) - 0.5, h(seed + 2.0) - 0.85) * 16.0 * v; // lifts off, mostly upward
  vec2 d = aEnd - p0;
  vec2 perp = normalize(vec2(-d.y, d.x) + vec2(0.0001));
  vec2 p = mix(p0, aEnd, e) + perp * sin(3.14159 * e) * aR.y * 34.0;

  // Roughly 6 in 10 pixels become readable digits; the others shrink to dim specks so the digits have room.
  float digit = step(0.4, h(seed + 9.0)) * (1.0 - extra);
  float bin = smoothstep(0.0, 0.3, since);
  float sBin = mix(aS.x, aS.x * mix(0.42, 1.3, digit), bin);
  float sz = mix(sBin, aS.y, smoothstep(0.0, 1.0, e));
  float glyph = digit * bin * (1.0 - smoothstep(0.7, 1.0, e));
  float dim = mix(1.0, mix(0.55, 1.0, digit), bin);
  dim = mix(dim, 1.0, smoothstep(0.5, 1.0, e));
  float live = smoothstep(0.0, 0.04, since);

  vec3 gold = vec3(0.98, 0.80, 0.22) * (0.88 + 0.12 * h(seed + 5.0));
  vec3 col = mix(aC0, gold, smoothstep(0.0, 0.3, since));
  col += (1.0 - smoothstep(0.0, 0.3, since)) * vec3(0.55, 0.45, 0.15); // a flash as the line passes
  col = mix(col, aC1, smoothstep(0.55, 1.0, e));

  vCol = vec4(col, live * uFade * dim);
  vGl = glyph;
  vId = floor(h(seed + floor((uT + seed) * 3.0)) * 2.0);
  float on = step(0.0, since);
  gl_Position = vec4(p.x / uRes.x * 2.0 - 1.0, 1.0 - p.y / uRes.y * 2.0, 0.0, 1.0) + vec4(0.0, 0.0, 2.0 * (1.0 - on), 0.0);
  gl_PointSize = sz * uDpr;
}`;

const FRAG = `#version 300 es
precision mediump float;
in vec4 vCol;
in float vGl;
flat in float vId;
uniform sampler2D uAtlas;
out vec4 o;
void main() {
  float g = texture(uAtlas, vec2((gl_PointCoord.x + vId) * 0.5, gl_PointCoord.y)).a;
  float a = mix(1.0, g, vGl) * vCol.a;
  o = vec4(vCol.rgb * a, a);
}`;

const LINE_VERT = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform vec4 uRect; // x, y, w, h
out vec2 vPx;
void main() {
  vec2 c = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1));
  vec2 p = uRect.xy + c * uRect.zw;
  vPx = c * uRect.zw;
  gl_Position = vec4(p.x / uRes.x * 2.0 - 1.0, 1.0 - p.y / uRes.y * 2.0, 0.0, 1.0);
}`;

const LINE_FRAG = `#version 300 es
precision highp float;
in vec2 vPx;
uniform vec4 uRect;
uniform float uOn;
out vec4 o;
void main() {
  float dy = vPx.y - uRect.w * 0.5;                 // distance from the line, px
  float core = 1.0 - smoothstep(0.0, 1.6, abs(dy));
  float glow = (dy < 0.0 ? exp(dy / 16.0) : exp(-dy / 4.0)) * 0.34;
  float edge = smoothstep(0.0, 14.0, vPx.x) * smoothstep(0.0, 14.0, uRect.z - vPx.x);
  float a = max(core, glow) * edge * uOn;
  o = vec4(vec3(0.914, 0.737, 0.133) * a, a);
}`;

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Layout box of `el` inside `root`, ignoring CSS transforms (which entrance animations are still applying). */
function layoutBox(el: HTMLElement, root: HTMLElement) {
  let x = 0;
  let y = 0;
  let n: HTMLElement | null = el;
  while (n && n !== root) {
    x += n.offsetLeft;
    y += n.offsetTop;
    n = n.offsetParent as HTMLElement | null;
  }
  return n === root ? { x, y, w: el.offsetWidth, h: el.offsetHeight } : null;
}

function compile(gl: WebGL2RenderingContext, vs: string, fs: string) {
  const prog = gl.createProgram();
  for (const [type, src] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ] as const) {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? "shader");
    gl.attachShader(prog, sh);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "link");
  return prog;
}

/** The paper receipt, drawn in a 250x340 design space and scaled to the canvas. */
function drawReceipt(ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number) {
  const DW = 250;
  const DH = 340;
  ctx.setTransform(dpr * (w / DW), 0, 0, dpr * (h / DH), 0, 0);
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, DW, DH);
  ctx.fillStyle = INK;
  ctx.textBaseline = "alphabetic";
  const line = (text: string, y: number, size: number, bold = false, align: CanvasTextAlign = "left", x = 20) => {
    ctx.font = `${bold ? 700 : 500} ${size}px ${MONO}`;
    ctx.textAlign = align;
    ctx.fillText(text, align === "center" ? DW / 2 : align === "right" ? DW - 20 : x, y);
  };
  const dashes = (y: number) => {
    ctx.fillRect(20, y, DW - 40, 1);
    // punch the line into dashes
    ctx.fillStyle = PAPER;
    for (let x = 24; x < DW - 20; x += 8) ctx.fillRect(x, y - 1, 3, 3);
    ctx.fillStyle = INK;
  };
  line("CORNER MARKET", 38, 15, true, "center");
  line("14 MAR  ·  3 ITEMS", 56, 11, false, "center");
  dashes(72);
  const items: Array<[string, string]> = [
    ["SOURDOUGH LOAF", "6.50"],
    ["FREE-RANGE EGGS", "7.20"],
    ["OAT MILK X2", "9.80"],
  ];
  items.forEach(([name, price], i) => {
    line(name, 98 + i * 26, 12);
    line(price, 98 + i * 26, 12, false, "right");
  });
  dashes(166);
  line("SUBTOTAL", 190, 12);
  line("23.50", 190, 12, false, "right");
  line("TAX", 210, 12);
  line("0.00", 210, 12, false, "right");
  line("TOTAL", 240, 16, true);
  line("23.50", 240, 16, true, "right");
  dashes(256);
  // barcode
  const rnd = mulberry32(7);
  let x = 36;
  while (x < DW - 36) {
    const bw = 1 + Math.floor(rnd() * 3);
    ctx.fillRect(x, 272, bw, 36);
    x += bw + 1 + Math.floor(rnd() * 3);
  }
  line("THANK YOU", 328, 10, false, "center");
}

export function createHeroScan(opts: HeroScanOptions): HeroScan | null {
  const { stage, gl: canvas, paper } = opts;
  const ctx = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
  if (!ctx) return null;
  const gl: WebGL2RenderingContext = ctx;

  let prog: WebGLProgram;
  let lineProg: WebGLProgram;
  try {
    prog = compile(gl, VERT, FRAG);
    lineProg = compile(gl, LINE_VERT, LINE_FRAG);
  } catch (err) {
    console.warn("Hero animation unavailable, showing the dashboard instead:", err);
    return null;
  }

  const lowPower =
    (navigator.hardwareConcurrency ?? 8) <= 4 || ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const CELL = lowPower ? 12 : 9;
  const MAX_PARTICLES = lowPower ? 1300 : 2400;

  // Binary glyph atlas: "0" and "1" side by side, used as an alpha mask.
  const atlas = document.createElement("canvas");
  atlas.width = 128;
  atlas.height = 64;
  const actx = atlas.getContext("2d")!;
  actx.fillStyle = "#fff";
  actx.font = `700 64px ${MONO}`;
  actx.textAlign = "center";
  actx.textBaseline = "middle";
  actx.fillText("0", 32, 34);
  actx.fillText("1", 96, 34);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  const vao = gl.createVertexArray();
  const buf = gl.createBuffer();
  const FLOATS = 16;
  const STRIDE = FLOATS * 4;
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  const attrs: Array<[string, number, number]> = [
    ["aStart", 2, 0],
    ["aEnd", 2, 2],
    ["aR", 4, 4],
    ["aC0", 3, 8],
    ["aC1", 3, 11],
    ["aS", 2, 14],
  ];
  for (const [name, size, offset] of attrs) {
    const loc = gl.getAttribLocation(prog, name);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, STRIDE, offset * 4);
  }
  gl.bindVertexArray(null);

  const U = (n: string) => gl.getUniformLocation(prog, n);
  const uRes = U("uRes"), uT = U("uT"), uDpr = U("uDpr"), uFade = U("uFade"), uScan = U("uScan"), uFly = U("uFly"), uAtlas = U("uAtlas");
  const lRes = gl.getUniformLocation(lineProg, "uRes"), lRect = gl.getUniformLocation(lineProg, "uRect"), lOn = gl.getUniformLocation(lineProg, "uOn");

  const colorCtx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  colorCtx.canvas.width = colorCtx.canvas.height = 1;
  const readColor = (css: string): [number, number, number, number] => {
    colorCtx.clearRect(0, 0, 1, 1);
    colorCtx.fillStyle = "#000";
    colorCtx.fillStyle = css;
    colorCtx.fillRect(0, 0, 1, 1);
    const d = colorCtx.getImageData(0, 0, 1, 1).data;
    return [d[0] / 255, d[1] / 255, d[2] / 255, d[3] / 255];
  };

  let count = 0;
  let W = 0;
  let H = 0;
  let paperBox = { x: 0, y: 0, w: 0, h: 0 };
  let t = 0;
  let last = 0;
  let raf = 0;
  let visible = true;
  let playing = false;
  let doneFired = false;
  const frameTimes: number[] = [];

  /** Measure the page, build the particle buffer. Runs at the start of every play. */
  function build(): boolean {
    W = stage.offsetWidth + PAD * 2;
    H = stage.offsetHeight + PAD * 2;
    if (W < 200 || H < 200) return false;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);

    // Where the paper sits: centered on the dashboard card, sized to the space available.
    const fig = stage.querySelector("figure") as HTMLElement | null;
    const fb = (fig && layoutBox(fig, stage)) || { x: 0, y: 0, w: stage.offsetWidth, h: stage.offsetHeight };
    const s = Math.min(1.6, (fb.w * 0.68) / 250, (fb.h * 0.86) / 340);
    const cols = Math.max(8, Math.floor((250 * s) / CELL));
    const rows = Math.max(10, Math.floor((340 * s) / CELL));
    const pw = cols * CELL;
    const ph = rows * CELL;
    paperBox = { x: Math.round(PAD + fb.x + (fb.w - pw) / 2), y: Math.round(PAD + fb.y + (fb.h - ph) / 2 - 8), w: pw, h: ph };

    paper.width = Math.round(pw * dpr);
    paper.height = Math.round(ph * dpr);
    paper.style.left = `${paperBox.x}px`;
    paper.style.top = `${paperBox.y}px`;
    paper.style.width = `${pw}px`;
    paper.style.height = `${ph}px`;
    const pctx = paper.getContext("2d", { willReadFrequently: true })!;
    drawReceipt(pctx, pw, ph, dpr);

    // Average the paper's color inside each cell.
    const img = pctx.getImageData(0, 0, paper.width, paper.height).data;
    const cellColors = new Float32Array(cols * rows * 3);
    const cpx = CELL * dpr;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        let sr = 0, sg = 0, sb = 0, n = 0;
        const x0 = Math.floor(c * cpx), x1 = Math.min(paper.width, Math.floor((c + 1) * cpx));
        const y0 = Math.floor(r * cpx), y1 = Math.min(paper.height, Math.floor((r + 1) * cpx));
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            const i = (y * paper.width + x) * 4;
            sr += img[i]; sg += img[i + 1]; sb += img[i + 2]; n++;
          }
        }
        const o = (r * cols + c) * 3;
        cellColors[o] = sr / n / 255; cellColors[o + 1] = sg / n / 255; cellColors[o + 2] = sb / n / 255;
      }
    }

    // Candidate points for the dashboard, from the tagged elements.
    const cand: Array<{ x: number; y: number; c: RGB; s: number }> = [];
    stage.querySelectorAll<HTMLElement>("[data-px]").forEach((el) => {
      const b = layoutBox(el, stage);
      if (!b || b.w < 2 || b.h < 2) return;
      const { x: bx, w } = b;
      let { y, h } = b;
      let rgba: [number, number, number, number];
      let size: number;
      if (el.dataset.px === "text") {
        const sh = clamp(h * 0.4, 4, 16);
        y += (h - sh) / 2;
        h = sh;
        rgba = readColor(getComputedStyle(el).color);
        size = 4;
      } else {
        rgba = readColor(getComputedStyle(el).backgroundColor);
        size = clamp(h, 3, 5);
      }
      if (rgba[3] < 0.05) return;
      const g = 4;
      const nx = Math.max(1, Math.round(w / g));
      const ny = Math.max(1, Math.round(h / g));
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++) {
          cand.push({ x: PAD + bx + ((i + 0.5) * w) / nx, y: PAD + y + ((j + 0.5) * h) / ny, c: [rgba[0], rgba[1], rgba[2]], s: size });
        }
      }
    });
    if (cand.length < 50) return false;

    const rnd = mulberry32(20240314);
    for (let i = cand.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [cand[i], cand[j]] = [cand[j], cand[i]];
    }
    const cells = cols * rows;
    count = Math.min(MAX_PARTICLES, Math.max(cells, Math.min(cand.length, MAX_PARTICLES)));
    const targets = Array.from({ length: count }, (_, i) => cand[i % cand.length]);

    // Pair pixels with targets top-to-bottom (with some noise) so the flow reads as one motion.
    const starts = Array.from({ length: count }, (_, i) => {
      if (i < cells) {
        const c = i % cols, r = Math.floor(i / cols);
        return { x: paperBox.x + (c + 0.5) * CELL, y: paperBox.y + (r + 0.5) * CELL, ci: i, s: CELL, extra: false };
      }
      const ci = Math.floor(rnd() * cells);
      const c = ci % cols, r = Math.floor(ci / cols);
      return { x: paperBox.x + (c + 0.5 + (rnd() - 0.5) * 0.8) * CELL, y: paperBox.y + (r + 0.5 + (rnd() - 0.5) * 0.8) * CELL, ci, s: CELL * 0.7, extra: true };
    });
    const key = (y: number) => y / H + rnd() * 0.25;
    const sOrder = starts.map((p, i) => [key(p.y), i] as const).sort((a, b) => a[0] - b[0]);
    const tOrder = targets.map((p, i) => [key(p.y), i] as const).sort((a, b) => a[0] - b[0]);

    const data = new Float32Array(count * FLOATS);
    for (let k = 0; k < count; k++) {
      const sp = starts[sOrder[k][1]];
      const tp = targets[tOrder[k][1]];
      const o = k * FLOATS;
      data[o] = sp.x; data[o + 1] = sp.y;
      data[o + 2] = tp.x; data[o + 3] = tp.y;
      data[o + 4] = (sp.extra ? -1 : 1) * (1 + rnd() * 100); // seed; negative marks an extra pixel
      data[o + 5] = (rnd() - 0.5) * 2; // curve
      data[o + 6] = rnd(); // jitter
      data[o + 7] = clamp((tp.y / H) * 0.8 + rnd() * 0.2, 0, 1); // stagger
      data[o + 8] = cellColors[sp.ci * 3]; data[o + 9] = cellColors[sp.ci * 3 + 1]; data[o + 10] = cellColors[sp.ci * 3 + 2];
      data[o + 11] = tp.c[0]; data[o + 12] = tp.c[1]; data[o + 13] = tp.c[2];
      data[o + 14] = sp.s; data[o + 15] = tp.s;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return true;
  }

  function draw() {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    gl.useProgram(prog);
    gl.uniform2f(uRes, W, H);
    gl.uniform1f(uT, t);
    gl.uniform1f(uDpr, canvas.width / W);
    gl.uniform1f(uFade, 1 - smooth(T.fadeA, T.end - 0.1, t));
    gl.uniform4f(uScan, T.scanA, T.scanB, paperBox.y, paperBox.h);
    gl.uniform3f(uFly, T.flyAt, T.flySpread, T.flyDur);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(uAtlas, 0);
    gl.bindVertexArray(vao);
    gl.drawArrays(gl.POINTS, 0, count);
    gl.bindVertexArray(null);

    // The scan line.
    const prog01 = clamp((t - T.scanA) / (T.scanB - T.scanA), 0, 1);
    const on = smooth(T.scanA - 0.15, T.scanA + 0.05, t) * (1 - smooth(T.scanB, T.scanB + 0.2, t));
    if (on > 0) {
      const lh = 56;
      const lw = paperBox.w + 28;
      gl.useProgram(lineProg);
      gl.uniform2f(lRes, W, H);
      gl.uniform4f(lRect, paperBox.x - 14, paperBox.y + prog01 * paperBox.h - lh / 2, lw, lh);
      gl.uniform1f(lOn, on);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    // The paper above the scan line is gone; the pixels have taken its place.
    if (t < T.scanB + 0.05) {
      paper.style.clipPath = `inset(${(prog01 * paperBox.h).toFixed(1)}px -40px -40px -40px)`;
    } else if (paper.style.visibility !== "hidden") {
      paper.style.visibility = "hidden";
    }
  }

  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
  }

  function finish(failed: boolean) {
    stop();
    playing = false;
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (failed) opts.onFail();
    else if (!doneFired) opts.onDone();
    doneFired = true;
  }

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    const raw = (now - last) / 1000;
    last = now;
    t += Math.min(raw, 0.05); // a stall never skips the animation forward
    // Too slow (software rendering, a very old machine): drop the effect and show the page.
    if (t > 0.4 && frameTimes.length < 40) {
      frameTimes.push(raw);
      if (frameTimes.length === 40) {
        const sorted = [...frameTimes].sort((a, b) => a - b);
        if (sorted[20] > 0.045) return finish(true);
      }
    }
    draw();
    if (t >= T.fadeA && !doneFired) {
      doneFired = true;
      opts.onDone();
    }
    if (t >= T.end) finish(false);
  }

  function startLoop() {
    if (raf || !playing || !visible) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  const onLost = (e: Event) => {
    e.preventDefault();
    finish(true);
  };
  canvas.addEventListener("webglcontextlost", onLost);

  return {
    play() {
      stop();
      try {
        if (!build()) {
          opts.onFail();
          return false;
        }
      } catch {
        opts.onFail();
        return false;
      }
      t = 0;
      doneFired = false;
      frameTimes.length = 0;
      playing = true;
      paper.style.visibility = "";
      paper.style.clipPath = "inset(0px -40px -40px -40px)";
      opts.onStart();
      draw();
      startLoop();
      return true;
    },
    setVisible(v) {
      visible = v;
      if (!v) stop();
      else startLoop();
    },
    destroy() {
      stop();
      canvas.removeEventListener("webglcontextlost", onLost);
      gl.deleteBuffer(buf);
      gl.deleteVertexArray(vao);
      gl.deleteTexture(tex);
      gl.deleteProgram(prog);
      gl.deleteProgram(lineProg);
    },
  };
}
