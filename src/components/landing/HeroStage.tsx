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
      io = new IntersectionObserver(
        ([entry]) => {
          engine.setVisible(entry.isIntersecting);
          if (entry.isIntersecting && !started) {
            started = true;
            engine.play();
          }
        },
        { threshold: 0.5 },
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
