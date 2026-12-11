"use client";

import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { useEffect } from "react";
import { setLenis } from "@/lib/smoothScroll";

/*
 * Smooth wheel scrolling for the whole site (Lenis). The page still scrolls natively
 * underneath, so every "scroll" listener (hero film, reel, header) keeps working.
 *   - Off for people who ask for reduced motion, and on touch (native momentum is better).
 *   - Paused while the splash curtain holds the page (html[data-splash]).
 *   - Wheel inside a dialog (contact, apply) scrolls the dialog, not the page.
 */
export function SmoothScroll() {
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let lenis: Lenis | null = null;
    let observer: MutationObserver | null = null;

    const start = () => {
      if (lenis || motion.matches) return;
      lenis = new Lenis({
        autoRaf: true,
        lerp: 0.1,
        smoothWheel: true,
        prevent: (node) => !!node.closest("dialog")
      });
      setLenis(lenis);
      const html = document.documentElement;
      const sync = () => (html.hasAttribute("data-splash") ? lenis?.stop() : lenis?.start());
      sync();
      observer = new MutationObserver(sync);
      observer.observe(html, { attributes: true, attributeFilter: ["data-splash"] });
    };
    const stop = () => {
      observer?.disconnect();
      observer = null;
      lenis?.destroy();
      lenis = null;
      setLenis(null);
    };
    const onMotion = () => (motion.matches ? stop() : start());

    start();
    motion.addEventListener("change", onMotion);
    return () => {
      motion.removeEventListener("change", onMotion);
      stop();
    };
  }, []);

  return null;
}
