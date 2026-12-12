"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { site } from "@/lib/content";

/*
 * Senevon logo that follows its background: the dark-text artwork on light surfaces,
 * the light-text artwork on dark ones.
 *
 * tone="auto" (default) reads the colour actually painted behind the logo (overlays above
 * it, such as the splash curtain, don't count), so it follows the header floating over
 * the dark hero, a sticky header scrolling across sections, and page changes.
 * Before the first check it assumes the light page background; CSS can override that
 * for known dark spots via .logo:not([data-detected]).
 * Pass tone="light" or tone="dark" to name the surface outright.
 *
 * Both images are in the markup and CSS shows one, so switching never waits on a
 * download. The hidden one is display:none, which also keeps it out of the
 * accessibility tree: exactly one alt text is read.
 */

type Surface = "light" | "dark";

const SRC = {
  light: "/logo/logo-dark-web.webp", // dark lettering, for light surfaces (lossless WebP)
  dark: "/logo/logo-light-web.webp" // light lettering, for dark surfaces
} as const;
const WIDTH = 753;
const HEIGHT = 160;

export function Logo({ tone = "auto", className }: { tone?: "auto" | Surface; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const pathname = usePathname();
  const [detected, setDetected] = useState<Surface | null>(null);
  const surface = tone === "auto" ? (detected ?? "light") : tone;

  useEffect(() => {
    const el = ref.current;
    if (tone !== "auto" || !el) return;

    let raf = 0;
    const update = () => {
      raf = 0;
      setDetected(surfaceBehind(el));
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();

    // Only a logo in a fixed or sticky box can move across different backgrounds on scroll
    const moves = inPinnedBox(el);
    if (moves) window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("load", schedule);
    const scheme = window.matchMedia("(prefers-color-scheme: dark)");
    scheme.addEventListener("change", schedule);
    // Layout changes (sections mounting, fonts arriving) can move what sits behind it
    const layout = new ResizeObserver(schedule);
    layout.observe(document.body);

    return () => {
      cancelAnimationFrame(raf);
      if (moves) window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("load", schedule);
      scheme.removeEventListener("change", schedule);
      layout.disconnect();
    };
  }, [tone, pathname]);

  return (
    <span ref={ref} className={className ? `logo ${className}` : "logo"} data-surface={surface} data-detected={tone === "auto" && detected ? "" : undefined}>
      <img className="logo__img logo__img--light" src={SRC.light} alt={site.name} width={WIDTH} height={HEIGHT} decoding="async" />
      <img className="logo__img logo__img--dark" src={SRC.dark} alt={site.name} width={WIDTH} height={HEIGHT} decoding="async" />
    </span>
  );
}

/* Background detection ---------------------------------------------------------- */

function surfaceBehind(el: HTMLElement): Surface {
  const lum = backdropLuminance(el);
  // Pick whichever artwork contrasts more: black lettering vs the #ccc light lettering (L ≈ 0.60).
  // They break even at L ≈ 0.13, so mid tones like the brand orange keep the dark artwork.
  const vsDarkInk = (lum + 0.05) / 0.05;
  const vsLightInk = (0.604 + 0.05) / (lum + 0.05);
  return vsLightInk > vsDarkInk ? "dark" : "light";
}

function backdropLuminance(el: HTMLElement): number {
  const r = el.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  const onScreen = r.width > 0 && x >= 0 && y >= 0 && x < window.innerWidth && y < window.innerHeight;

  // On screen: what is painted under the logo's centre, topmost first, from the logo
  // down. Anything listed before the logo is on top of it (the splash curtain, a modal)
  // and is not its background. This sees past a transparent header to whatever section
  // it currently overlaps.
  // Off screen (or not laid out): the logo's own ancestors.
  let stack: Element[] = [];
  if (onScreen) {
    const hits = document.elementsFromPoint(x, y);
    const self = hits.findIndex((n) => el.contains(n));
    if (self >= 0) stack = hits.slice(self);
  }
  if (!stack.length) stack = ancestors(el);
  for (const node of stack) {
    if (el.contains(node)) continue;
    const rgb = solidColor(getComputedStyle(node).backgroundColor);
    if (rgb) return luminance(rgb);
  }
  return 1; // nothing painted: the browser canvas, white
}

function ancestors(el: HTMLElement): Element[] {
  const out: Element[] = [];
  for (let n = el.parentElement; n; n = n.parentElement) out.push(n);
  return out;
}

function inPinnedBox(el: HTMLElement): boolean {
  for (let n: HTMLElement | null = el; n; n = n.parentElement) {
    const pos = getComputedStyle(n).position;
    if (pos === "fixed" || pos === "sticky") return true;
  }
  return false;
}

/* "rgb(r, g, b)", "rgba(r, g, b, a)" or "rgb(r g b / a)"; null when (mostly) transparent */
function solidColor(value: string): [number, number, number] | null {
  const m = value.match(/rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?/);
  if (!m) return null;
  let a = m[4] === undefined ? 1 : parseFloat(m[4]);
  if (m[4]?.endsWith("%")) a /= 100;
  if (a < 0.5) return null;
  return [+m[1], +m[2], +m[3]];
}

function luminance([r, g, b]: [number, number, number]): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
