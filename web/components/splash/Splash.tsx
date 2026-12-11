"use client";

import { useEffect, useRef, useState } from "react";
import { loadProgress, onLoadProgress, trackLoad } from "@/lib/loading";
import "./splash.css";

/*
 * Splash curtain: solid orange over the page while it loads, with an oversized percentage
 * in the bottom-right corner that grows more opaque as it counts up. At 100% the count
 * fades out, the SENEVON wordmark fades in letter by letter, holds for 1.5 s, and the
 * curtain slides up and is removed.
 *
 * The number follows real progress (document + images, fonts, and whatever the page
 * registers, e.g. the hero's first frames), eased so it counts rather than jumps.
 * It is server-rendered so it covers the very first paint; without JavaScript a
 * <noscript> style hides it, and a CSS timer lifts it if scripts fail to run.
 */

const MIN_SHOW_MS = 900; // never just a flash
const MAX_WAIT_MS = 7000; // slow network: reveal anyway, the page keeps streaming
const COUNT_MS = 260; // easing time constant for the displayed number
const MIN_SPEED = 0.00045; // per ms: at least 45% a second when catching up
const WORD = "SENEVON";
// Matches .splash__letter in splash.css: 0.15 s lead, 70 ms between letters, 0.9 s ease-out
// each, which looks complete about two thirds of the way through
const WORD_IN_MS = 150 + (WORD.length - 1) * 70 + 600; // the whole word reads as in
const HOLD_MS = 1500; // wordmark stays this long before the curtain lifts

export function Splash() {
  const rootRef = useRef<HTMLDivElement>(null);
  const numRef = useRef<HTMLSpanElement>(null);
  const [phase, setPhase] = useState<"loading" | "brand" | "leaving" | "gone">("loading");

  useEffect(() => {
    const root = rootRef.current;
    const num = numRef.current;
    const count = num?.parentElement;
    if (!root || !num || !count) return;
    const html = document.documentElement;
    html.dataset.splash = ""; // locks scrolling while the curtain is down

    // Built-in tasks: the document with its images, and the fonts
    const doc = trackLoad("document", 2);
    const syncDoc = () => doc(document.readyState === "complete" ? 1 : document.readyState === "interactive" ? 0.5 : 0.1);
    syncDoc();
    document.addEventListener("readystatechange", syncDoc);
    window.addEventListener("load", syncDoc);
    const fonts = trackLoad("fonts", 1);
    (document.fonts?.ready ?? Promise.resolve()).then(() => fonts(1)).catch(() => fonts(1));

    const start = performance.now();
    let target = loadProgress();
    let shown = 0;
    let lastPaint = -1;
    let last = start;
    let raf = 0;
    let armed = false; // true once every component has mounted and registered its tasks
    let leaving = false;

    const paint = () => {
      const n = Math.floor(shown * 100);
      if (n === lastPaint) return;
      lastPaint = n;
      num.textContent = String(n);
      // more opaque as it counts: 12% at 0 up to 100% at 100
      count.style.opacity = (0.12 + 0.88 * shown).toFixed(3);
    };

    const leave = () => {
      if (leaving) return;
      leaving = true;
      shown = 1;
      lastPaint = -1;
      paint();
      setPhase("brand");
    };

    const tick = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      const elapsed = now - start;
      const goal = elapsed > MAX_WAIT_MS ? 1 : target;
      // eased, with a minimum speed so the last few percent don't crawl
      shown += Math.max((goal - shown) * (1 - Math.exp(-dt / COUNT_MS)), MIN_SPEED * dt);
      if (shown > goal) shown = goal;
      paint();
      if (armed && shown >= 1 && elapsed >= MIN_SHOW_MS) return leave();
      raf = requestAnimationFrame(tick);
    };

    const off = onLoadProgress((p) => {
      target = p;
    });
    // Wait two frames so components further down the page have registered their tasks
    const arm = requestAnimationFrame(() => requestAnimationFrame(() => {
      armed = true;
      target = loadProgress();
    }));
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(arm);
      off();
      document.removeEventListener("readystatechange", syncDoc);
      window.removeEventListener("load", syncDoc);
      delete html.dataset.splash;
    };
  }, []);

  // Wordmark: fade in, hold, then lift the curtain
  useEffect(() => {
    if (phase !== "brand") return;
    const t = setTimeout(() => setPhase("leaving"), WORD_IN_MS + HOLD_MS);
    return () => clearTimeout(t);
  }, [phase]);

  // After the slide: unlock scrolling and remove the curtain
  useEffect(() => {
    if (phase !== "leaving") return;
    const root = rootRef.current;
    delete document.documentElement.dataset.splash;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const finish = () => setPhase("gone");
    if (reduce || !root) {
      const t = setTimeout(finish, 250);
      return () => clearTimeout(t);
    }
    // only the curtain's own slide counts, not transitions inside it
    const onEnd = (e: TransitionEvent) => {
      if (e.target === root && e.propertyName === "transform") finish();
    };
    root.addEventListener("transitionend", onEnd);
    const t = setTimeout(finish, 1600); // in case transitionend never fires
    return () => {
      root.removeEventListener("transitionend", onEnd);
      clearTimeout(t);
    };
  }, [phase]);

  if (phase === "gone") return null;

  return (
    <div ref={rootRef} className="splash" data-phase={phase} aria-hidden="true">
      <noscript>
        <style>{".splash{display:none}"}</style>
      </noscript>
      <p className="splash__word">
        {[...WORD].map((ch, i) => (
          <span key={i} className="splash__letter" style={{ "--i": i } as React.CSSProperties}>
            {ch}
          </span>
        ))}
      </p>
      <span className="splash__corner">
        <span className="splash__count">
          <span ref={numRef} className="splash__num">
            0
          </span>
          <span className="splash__pct">%</span>
        </span>
      </span>
    </div>
  );
}
