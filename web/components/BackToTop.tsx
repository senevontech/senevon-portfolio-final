"use client";

import { scrollToY } from "@/lib/smoothScroll";

/** Smoothly back to the top of the page (through Lenis when it runs). */
export function BackToTop({ className }: { className?: string }) {
  return (
    <button type="button" className={className} onClick={() => scrollToY(0)}>
      Back to top
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 19V5M5 12l7-7 7 7" />
      </svg>
    </button>
  );
}
