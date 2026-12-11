import type Lenis from "lenis";

/*
 * The page's Lenis instance (see components/SmoothScroll.tsx), shared so code that scrolls
 * the page itself goes through it: a native smooth scroll and Lenis would fight.
 */
let instance: Lenis | null = null;

export function setLenis(l: Lenis | null) {
  instance = l;
}

/** Smoothly scroll the page to `top` (px): through Lenis when it runs, natively otherwise. */
export function scrollToY(top: number) {
  if (instance) instance.scrollTo(top);
  else window.scrollTo({ top, behavior: "smooth" });
}
