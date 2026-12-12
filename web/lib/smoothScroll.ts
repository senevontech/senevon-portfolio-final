import type Lenis from "lenis";

/*
 * The page's Lenis instance (see components/SmoothScroll.tsx), shared so code that scrolls
 * the page itself goes through it: a native smooth scroll and Lenis would fight. Scroll-
 * linked effects subscribe with onSmoothScroll() and get Lenis's smoothed position each
 * frame it moves (or the native position when Lenis is off: touch, reduced motion).
 */
let instance: Lenis | null = null;
type Listener = (y: number) => void;
const listeners = new Set<Listener>();
let unbind: (() => void) | null = null;

function bind() {
  unbind?.();
  unbind = null;
  if (!listeners.size) return;
  const emit = (y: number) => listeners.forEach((fn) => fn(y));
  if (instance) {
    const l = instance;
    const onLenis = (e: Lenis) => emit(e.scroll);
    l.on("scroll", onLenis);
    unbind = () => l.off("scroll", onLenis);
  } else {
    const onNative = () => emit(window.scrollY);
    window.addEventListener("scroll", onNative, { passive: true });
    unbind = () => window.removeEventListener("scroll", onNative);
  }
}

export function setLenis(l: Lenis | null) {
  instance = l;
  bind();
}

/** Smoothly scroll the page to `top` (px): through Lenis when it runs, natively otherwise. */
export function scrollToY(top: number) {
  if (instance) instance.scrollTo(top);
  else window.scrollTo({ top, behavior: "smooth" });
}

/** Calls `fn` with the scroll position whenever it moves (Lenis's, when Lenis runs). */
export function onSmoothScroll(fn: Listener): () => void {
  listeners.add(fn);
  bind();
  return () => {
    listeners.delete(fn);
    bind();
  };
}

/** Freezes page scrolling (an open menu) and releases it again. */
export function lockScroll(locked: boolean) {
  document.documentElement.style.overflow = locked ? "hidden" : "";
  if (instance) {
    if (locked) instance.stop();
    else instance.start();
  }
}
