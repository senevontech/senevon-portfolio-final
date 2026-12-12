"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { builds, reelStatement } from "@/lib/content";
import "./build-reel.css";
import { lazyPosters } from "@/lib/lazyPosters";
import { watchLayout } from "@/lib/watchLayout";

/*
 * "What we build": eight video cards on true black, played by scroll.
 *
 * Once the section fills the screen it pins, and the scroll position runs this sequence
 * (scrubbed, so scrolling back plays it in reverse):
 *   1. four small rounded orange cubes pop up at the bottom of the screen;
 *   2. they rise and scale up while their clip opens, becoming the first row of cards
 *      (the orange fades away to reveal each clip);
 *   3. four more cubes pop up and do the same, landing on top of the first row, which
 *      sinks back and up behind them (a stacked-cards depth effect);
 *   4. an oversized grey statement fades in;
 *   5. the page carries on to the next section.
 * Narrow screens: each row of four lands as a 2 x 2 block.
 *
 * Smoothness: the drawn progress eases toward the scroll position every frame (frame-rate
 * independent), and only transform, clip-path and opacity change. Positions are measured
 * once per resize; scrolling never reads layout. Clips (360p) stream only for cards that
 * have landed, are on screen and are not covered. Low-end devices and data saver get
 * posters only. Reduced motion, short screens and no JavaScript get a static grid.
 */

const N = builds.length; // 8: two rows of four
const PER_ROW = 4;
// Timeline (fractions of the pinned scroll)
const ROWS = [
  { pop: 0.0, rise: 0.07 },
  { pop: 0.41, rise: 0.48 }
];
const POP_DUR = 0.07;
const POP_STAGGER = 0.016;
const RISE_DUR = 0.21;
const RISE_STAGGER = 0.026;
const TEXT_FROM = 0.8;
const TEXT_DUR = 0.12;
const SMOOTH_MS = 90; // easing time constant for the drawn progress

const clipUrl = (id: number, q: 360 | 720) => `https://assets.mixkit.co/videos/${id}/${id}-${q}.mp4`;
const posterUrl = (id: number) => `https://assets.mixkit.co/videos/${id}/${id}-thumb-360-0.jpg`;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeOutBack = (t: number) => {
  const c = 1.7;
  return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
};

function isLowEnd() {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return (
    nav.connection?.saveData === true ||
    (nav.hardwareConcurrency ?? 8) <= 4 ||
    (nav.deviceMemory ?? 8) <= 4 ||
    window.matchMedia("(prefers-reduced-data: reduce)").matches
  );
}

export function BuildReel() {
  const sectionRef = useRef<HTMLElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLOListElement>(null);
  const statementRef = useRef<HTMLHeadingElement>(null);
  const [pinned, setPinned] = useState(false);

  // Pinned only when motion is welcome and the screen is tall enough for the stage
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: no-preference) and (min-height: 540px)");
    const update = () => setPinned(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // Video: plays when the card is on screen, has landed and is not covered by row two
  const ready = useRef<boolean[]>(Array(N).fill(true));
  const visible = useRef<boolean[]>(Array(N).fill(false));
  const syncVideo = useRef<(i: number) => void>(() => {});

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const stopPosters = lazyPosters(grid); // posters load as the cards approach, not on page load
    const videos = [...grid.querySelectorAll("video")];
    const lowEnd = isLowEnd() || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const small = () => pinned || window.innerWidth < 900;

    syncVideo.current = (i: number) => {
      const v = videos[i];
      if (!v || lowEnd) return;
      if (visible.current[i] && ready.current[i] && !document.hidden) {
        if (!v.getAttribute("src")) v.src = clipUrl(Number(v.dataset.clip), small() ? 360 : 720);
        if (v.paused) {
          v.play().catch(() => {
            /* autoplay refused (data saver, power saving): the poster stays */
          });
        }
      } else if (!v.paused) {
        v.pause();
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const i = videos.indexOf(e.target as HTMLVideoElement);
          visible.current[i] = e.isIntersecting;
          syncVideo.current(i);
        }
      },
      { threshold: 0.3 }
    );
    videos.forEach((v) => io.observe(v));
    const onVis = () => videos.forEach((_, i) => syncVideo.current(i));
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stopPosters();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      videos.forEach((v) => v.pause());
    };
  }, [pinned]);

  // The scroll-played sequence
  useLayoutEffect(() => {
    const section = sectionRef.current;
    const pin = pinRef.current;
    const grid = gridRef.current;
    const statement = statementRef.current;
    if (!section || !pin || !grid || !statement) return;
    const cards = [...grid.children] as HTMLElement[];
    const part = (c: HTMLElement, sel: string) => c.querySelector<HTMLElement>(sel)!;
    const cubes = cards.map((c) => part(c, ".reel__cube"));
    const shades = cards.map((c) => part(c, ".reel__shade"));
    const texts = cards.map((c) => part(c, ".reel__text"));

    const clearAll = () => {
      cards.forEach((c, i) => {
        c.style.transform = c.style.clipPath = c.style.visibility = "";
        cubes[i].style.opacity = shades[i].style.opacity = texts[i].style.opacity = "";
      });
      statement.style.opacity = statement.style.transform = "";
    };

    if (!pinned) {
      clearAll();
      ready.current.fill(true);
      cards.forEach((_, i) => syncVideo.current(i));
      return;
    }

    // ---- layout, cached (measured on mount, resize and when fonts arrive)
    type Slot = { w: number; h: number; fromX: number; fromY: number };
    let slots: Slot[] = [];
    let cube = 48;
    let sectionTop = 0;
    let run = 1;

    const measure = () => {
      clearAll();
      const pinBox = pin.getBoundingClientRect();
      const gridBox = grid.getBoundingClientRect();
      const gx = gridBox.left - pinBox.left;
      const gy = gridBox.top - pinBox.top;
      const stageH = pin.clientHeight;
      const w0 = cards[0].offsetWidth;
      const h0 = cards[0].offsetHeight;
      cube = Math.round(Math.min(64, Math.max(30, Math.min(w0, h0) * 0.24)));
      const cubeY = stageH - Math.max(28, stageH * 0.07) - cube / 2;
      slots = cards.map((c, i) => {
        const j = i % PER_ROW;
        const cx = gx + c.offsetLeft + c.offsetWidth / 2;
        const cy = gy + c.offsetTop + c.offsetHeight / 2;
        const cubeX = gx + ((j + 0.5) * gridBox.width) / PER_ROW; // four abreast, any layout
        return { w: c.offsetWidth, h: c.offsetHeight, fromX: cubeX - cx, fromY: cubeY - cy };
      });
      sectionTop = section.getBoundingClientRect().top + window.scrollY;
      run = Math.max(1, section.offsetHeight - window.innerHeight);
      last.fill("");
      lastText = -1;
    };

    // ---- drawing one progress value (writes only what changed)
    const last: string[] = Array(N).fill("");
    let lastText = -1;

    const cardState = (i: number, p: number) => {
      const row = i < PER_ROW ? 0 : 1;
      const j = i % PER_ROW;
      const a = clamp01((p - (ROWS[row].pop + j * POP_STAGGER)) / POP_DUR);
      const b = clamp01((p - (ROWS[row].rise + j * RISE_STAGGER)) / RISE_DUR);
      return { a, b };
    };

    const draw = (p: number) => {
      for (let i = 0; i < N; i++) {
        const { a, b } = cardState(i, p);
        // how far the card above (row two, same column) has landed on this one
        const k = i < PER_ROW ? easeInOut(cardState(i + PER_ROW, p).b) : 0;
        const key = `${a.toFixed(4)}|${b.toFixed(4)}|${k.toFixed(4)}`;
        if (key === last[i]) continue;
        last[i] = key;

        const c = cards[i];
        const s = slots[i];
        const wasReady = ready.current[i];
        ready.current[i] = b >= 1 && k < 0.4;

        if (a <= 0) {
          c.style.visibility = "hidden";
        } else if (b >= 1) {
          // landed; row one sinks back and up as row two lands on it
          c.style.visibility = c.style.clipPath = "";
          cubes[i].style.opacity = texts[i].style.opacity = "";
          if (k > 0) {
            c.style.transform = `perspective(1200px) translate3d(0, ${(-k * 0.13 * s.h).toFixed(1)}px, ${(-k * 130).toFixed(1)}px)`;
            shades[i].style.opacity = (k * 0.62).toFixed(3);
          } else {
            c.style.transform = shades[i].style.opacity = "";
          }
        } else {
          // cube -> card: rises, scales up, clip opens from a rounded square to the full card
          const e = easeInOut(b);
          const side = cube * (b > 0 ? 1 : easeOutBack(a)); // on-screen cube size while it pops
          const scale = lerp(0.62, 1, e);
          const hw = lerp(side / (2 * scale), s.w / 2, e);
          const hh = lerp(side / (2 * scale), s.h / 2, e);
          const radius = lerp((side * 0.26) / scale, 0, easeOut(b));
          c.style.visibility = "";
          c.style.transform = `translate3d(${(s.fromX * (1 - e)).toFixed(1)}px, ${(s.fromY * (1 - e)).toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
          c.style.clipPath = `inset(${(s.h / 2 - hh).toFixed(1)}px ${(s.w / 2 - hw).toFixed(1)}px round ${radius.toFixed(1)}px)`;
          cubes[i].style.opacity = (1 - clamp01((b - 0.35) / 0.45)).toFixed(3);
          texts[i].style.opacity = clamp01((b - 0.7) / 0.3).toFixed(3);
          shades[i].style.opacity = "";
        }
        if (wasReady !== ready.current[i]) syncVideo.current(i);
      }

      const t = easeOut(clamp01((p - TEXT_FROM) / TEXT_DUR));
      if (t !== lastText) {
        lastText = t;
        statement.style.opacity = (0.5 * t).toFixed(3); // settles at 50%
        statement.style.transform = t >= 1 ? "" : `translate3d(0, ${((1 - t) * 36).toFixed(1)}px, 0)`;
      }
    };

    // ---- smoothing loop: the drawn progress glides toward the scroll position
    let target = 0;
    let current = 0;
    let raf = 0;
    let lastTime = 0;
    const readTarget = () => clamp01((window.scrollY - sectionTop) / run);

    const tick = (now: number) => {
      const dt = Math.min(64, now - lastTime || 16);
      lastTime = now;
      current += (target - current) * (1 - Math.exp(-dt / SMOOTH_MS));
      if (Math.abs(target - current) < 0.0004) current = target;
      draw(current);
      raf = current === target ? 0 : requestAnimationFrame(tick);
    };
    const kick = () => {
      if (!raf) {
        lastTime = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };
    const onScroll = () => {
      target = readTarget();
      kick();
    };
    const onResize = () => {
      measure();
      target = current = readTarget();
      draw(current);
    };

    measure();
    target = current = readTarget();
    draw(current);
    document.fonts?.ready.then(onResize).catch(() => {});
    window.addEventListener("scroll", onScroll, { passive: true });
    const unwatch = watchLayout([pin, grid], onResize); // also catches re-wrapping text
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      unwatch();
    };
  }, [pinned]);

  return (
    <section ref={sectionRef} className="reel" data-theme="dark" data-pinned={pinned ? "" : undefined} aria-labelledby="reel-title">
      <div ref={pinRef} className="reel__pin">
        <div className="container reel__inner">
          <p className="reel__eyebrow">What we build</p>

          <ol className="reel__grid" ref={gridRef}>
            {builds.map((b, i) => (
              <li key={b.title} className="reel__card">
                <div className="reel__media">
                  <video
                    muted
                    loop
                    playsInline
                    preload="none"
                    data-poster={posterUrl(b.clip)}
                    data-clip={b.clip}
                    aria-hidden="true"
                    tabIndex={-1}
                  />
                  <p className="reel__meta">
                    <span>{String(i + 1).padStart(2, "0")}</span>
                    <span>{b.area}</span>
                  </p>
                </div>
                <div className="reel__text">
                  <h3 className="reel__title">{b.title}</h3>
                  <p className="reel__line">{b.line}</p>
                </div>
                <span className="reel__shade" aria-hidden="true" />
                <span className="reel__cube" aria-hidden="true" />
              </li>
            ))}
          </ol>

          <h2 ref={statementRef} id="reel-title" className="reel__statement">
            {reelStatement}
          </h2>
        </div>
      </div>
    </section>
  );
}
