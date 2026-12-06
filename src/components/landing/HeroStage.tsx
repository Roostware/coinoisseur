"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type { HeroScan } from "./heroScan";
import { ReplayIcon } from "./Icons";
import { Scene } from "./Scene";

/**
 * Wraps the hero dashboard. With JavaScript, WebGL and motion allowed, a paper receipt is scanned,
 * turns into pixels and binary, and reassembles as the dashboard (engine in heroScan.ts, loaded
 * after first paint). In every other case, including before the script arrives, the dashboard is
 * simply there: its own CSS demo loop plays in the "static" state, and with reduced motion it holds
 * still. `data-hero` drives the CSS in globals.css: absent -> waiting, "play", "done", "static".
 */
export function HeroStage({ children, className = "", style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  const stage = useRef<HTMLDivElement>(null);
  const glRef = useRef<HTMLCanvasElement>(null);
  const paperRef = useRef<HTMLCanvasElement>(null);
  const scan = useRef<HeroScan | null>(null);

  useEffect(() => {
    const el = stage.current;
    const gl = glRef.current;
    const paper = paperRef.current;
    if (!el || !gl || !paper) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.dataset.hero = "static";
      return;
    }

    let cancelled = false;
    let io: IntersectionObserver | undefined;
    let started = false;

    import("./heroScan").then(({ createHeroScan }) => {
      if (cancelled) return;
      const engine = createHeroScan({
        stage: el,
        gl,
        paper,
        onStart: () => (el.dataset.hero = "play"),
        onDone: () => (el.dataset.hero = "done"),
        onFail: () => (el.dataset.hero = "static"),
      });
      if (!engine) {
        el.dataset.hero = "static";
        return;
      }
      scan.current = engine;
      // "Visible enough" is measured in pixels, not as a ratio: on a short phone the stage can be
      // taller than twice the screen, so no ratio threshold would ever be reached.
      io = new IntersectionObserver(
        ([entry]) => {
          const need = Math.min(entry.boundingClientRect.height * 0.5, window.innerHeight * 0.45);
          const on = entry.isIntersecting && entry.intersectionRect.height >= need;
          engine.setVisible(on);
          if (on && !started) {
            started = true;
            engine.play();
          }
        },
        { threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1] },
      );
      io.observe(el);
    });

    return () => {
      cancelled = true;
      io?.disconnect();
      scan.current?.destroy();
      scan.current = null;
    };
  }, []);

  return (
    <div ref={stage} className={`mg-stage relative ${className}`} style={style}>
      <Scene pause className="mg-stage-body">
        {children}
      </Scene>
      <div className="mg-stage-layer" aria-hidden="true">
        <canvas ref={paperRef} className="mg-paper" />
        <canvas ref={glRef} className="mg-gl" />
      </div>
      <button
        type="button"
        className="mg-replay mg-focus absolute bottom-0 left-0 inline-flex items-center gap-1.5 rounded-mg-sm px-2 py-1 text-[13px] leading-[18px] text-mg-muted hover:text-mg-ink"
        onClick={() => scan.current?.play()}
      >
        <ReplayIcon size={14} />
        Replay
      </button>
    </div>
  );
}
