"use client";

import { scrollToY } from "@/lib/smoothScroll";

/*
 * Takes the visitor back up to the "Start a project" form: the point in the numbers section's
 * scroll where the form is open (NumbersSection.tsx: the form holds from 198 to 270 of 350).
 */
const FORM_AT = 234 / 350;

export function StartProjectButton({ className, children }: { className?: string; children: React.ReactNode }) {
  const go = () => {
    const s = document.getElementById("contact");
    if (!s) return;
    const top = s.getBoundingClientRect().top + window.scrollY;
    const run = Math.max(0, s.offsetHeight - window.innerHeight);
    scrollToY(top + run * (s.hasAttribute("data-pinned") ? FORM_AT : 1));
  };
  return (
    <button type="button" className={className} onClick={go}>
      {children}
    </button>
  );
}
