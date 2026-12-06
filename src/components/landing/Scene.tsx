"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

/**
 * Wraps a piece of the page so its animations only cost anything while it is on screen.
 * It has two independent jobs, and each one only costs what it needs:
 *
 *  - `reveal`: `data-seen` goes "no" (hidden start state) -> "yes" the first time the element
 *    scrolls into view, which plays the one-shot entrance animations (`.mg-in-*`) once. Anything
 *    already on screen at load is simply "yes". The observer disconnects after that, so a
 *    revealed element costs nothing further. Before hydration, with JavaScript off, or with
 *    reduced motion, nothing is hidden and the finished state shows.
 *
 *  - `pause`: `data-view` follows the element in and out of the viewport, and the looping
 *    animations inside are paused while it is "out" (the list of animated classes is in
 *    globals.css). Use it only for scenes with real looping animation, because each flip
 *    restyles those elements.
 *
 * It uses IntersectionObserver and no scroll handlers, so scrolling itself stays free.
 */
export function Scene({
  children,
  className,
  style,
  reveal = false,
  pause = false,
  as: Tag = "div",
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  reveal?: boolean;
  pause?: boolean;
  as?: "div" | "li" | "section";
}) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || (!reveal && !pause)) return;
    const rect = el.getBoundingClientRect();
    const onScreen = rect.top < window.innerHeight && rect.bottom > 0;
    if (pause) el.dataset.view = onScreen ? "in" : "out";
    let revealed = false;
    if (reveal) {
      revealed = onScreen;
      el.dataset.seen = onScreen ? "yes" : "no";
    }
    if (revealed && !pause) return; // nothing left to watch

    const io = new IntersectionObserver(
      ([entry]) => {
        if (pause) el.dataset.view = entry.isIntersecting ? "in" : "out";
        if (reveal && !revealed && entry.isIntersecting && entry.intersectionRatio >= 0.1) {
          revealed = true;
          el.dataset.seen = "yes";
          if (!pause) io.disconnect();
        }
      },
      { threshold: [0, 0.1] },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [reveal, pause]);

  // The ref is typed loosely because the tag varies; every allowed tag is an HTMLElement.
  return (
    <Tag ref={ref as never} className={className} style={style}>
      {children}
    </Tag>
  );
}
