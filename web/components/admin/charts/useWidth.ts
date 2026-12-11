"use client";

import { useCallback, useState } from "react";

/**
 * Track an element's width so SVG charts draw at their real size.
 * Returns a callback ref, so it keeps working when the element remounts
 * (e.g. after switching from the table view back to the chart).
 */
export function useWidth<T extends HTMLElement>(fallback = 640) {
  const [width, setWidth] = useState(fallback);

  const ref = useCallback((el: T | null) => {
    if (!el) return;
    const measure = (w: number) => setWidth(Math.max(280, Math.floor(w)));
    measure(el.clientWidth);
    const observer = new ResizeObserver(([entry]) => measure(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return [ref, width] as const;
}
