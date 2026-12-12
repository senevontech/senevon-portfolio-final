"use client";

import { useEffect } from "react";
import { onSmoothScroll } from "@/lib/smoothScroll";
import { watchLayout } from "@/lib/watchLayout";

/*
 * Scroll effects for the page's content sections, driven by the Lenis scroll:
 *   [data-reveal]      gains .is-in once it scrolls into view (CSS does the motion:
 *                      titles rise word by word, rows and cards rise in turn)
 *   [data-progress]    gets --p, 0..1 as it crosses the screen (the process line fills)
 *   [data-drift="k"]   drifts against the scroll by k (a fraction of the screen height)
 * Positions are measured on resize, never while scrolling; only CSS variables and
 * transforms are written. Reduced motion: everything shown, nothing moves.
 */
export function ScrollFX() {
  useEffect(() => {
    const reveals = [...document.querySelectorAll<HTMLElement>("[data-reveal]")];
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      reveals.forEach((el) => el.classList.add("is-in"));
      return;
    }

    document.documentElement.dataset.fx = ""; // hidden-until-revealed styles apply from now
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.add("is-in");
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0.1 }
    );
    reveals.forEach((el) => io.observe(el));

    type Linked = { el: HTMLElement; top: number; h: number; drift: number; progress: boolean; last: string };
    const linked: Linked[] = [...document.querySelectorAll<HTMLElement>("[data-progress], [data-drift]")].map((el) => ({
      el,
      top: 0,
      h: 0,
      drift: Number(el.dataset.drift ?? 0),
      progress: el.hasAttribute("data-progress"),
      last: ""
    }));
    let vh = window.innerHeight;
    const measure = () => {
      vh = window.innerHeight;
      for (const l of linked) {
        // measured on the parent: the element's own drift transform must not move its box
        const box = (l.drift ? l.el.parentElement! : l.el).getBoundingClientRect();
        l.top = box.top + window.scrollY;
        l.h = box.height;
        l.last = "";
      }
    };
    const update = (y: number) => {
      for (const l of linked) {
        const p = Math.min(1, Math.max(0, (y + vh - l.top) / (vh + l.h)));
        const key = p.toFixed(4);
        if (key === l.last) continue;
        l.last = key;
        if (l.progress) l.el.style.setProperty("--p", key);
        if (l.drift) l.el.style.transform = `translate3d(0, ${((0.5 - p) * l.drift * vh).toFixed(1)}px, 0)`;
      }
    };

    measure();
    update(window.scrollY);
    const off = onSmoothScroll(update);
    const unwatch = watchLayout([document.body], () => {
      measure();
      update(window.scrollY);
    });
    return () => {
      delete document.documentElement.dataset.fx;
      io.disconnect();
      off();
      unwatch();
    };
  }, []);

  return null;
}
