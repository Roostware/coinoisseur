"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * The sticky nav. A 1px sentinel at the very top of the page is watched with an
 * IntersectionObserver; once it scrolls away the nav gets a hairline underneath. That replaces
 * an animated blur tied to the scroll position, which was costly to repaint while scrolling.
 */
export function StickyNav({ children }: { children: ReactNode }) {
  const nav = useRef<HTMLElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const target = sentinel.current;
    if (!target) return;
    const io = new IntersectionObserver(([entry]) => {
      nav.current?.setAttribute("data-stuck", String(!entry.isIntersecting));
    });
    io.observe(target);
    return () => io.disconnect();
  }, []);

  return (
    <>
      <div ref={sentinel} className="pointer-events-none absolute left-0 top-0 h-px w-px" aria-hidden="true" />
      <header ref={nav} className="mg-nav">
        {children}
      </header>
    </>
  );
}
