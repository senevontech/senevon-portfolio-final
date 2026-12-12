"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { designs, showcase } from "@/lib/content";
import { lazyPosters } from "@/lib/lazyPosters";
import { watchLayout } from "@/lib/watchLayout";
import "./design-showcase.css";

/*
 * Senevon Studio design showcase: our best web, UI and product design, as twelve 4:3 video
 * cards on true black, in the studio's electric lime.
 *
 * Once the section fills the screen it pins, and the scroll position runs this sequence
 * (scrubbed, so scrolling back plays it in reverse), with the same card motion as "What we
 * build" and Senevon Studio:
 *   1. the oversized title and description rise in;
 *   2. four small rounded lime cubes pop up at the bottom of the screen, rise and scale up
 *      while their clip opens, becoming the first row of cards;
 *   3. the second and third rows do the same, each landing in its own row under the one
 *      before (no stacking): a 4 x 3 grid.
 * Phones: three rows, each a swipeable carousel of four once it has landed.
 *
 * Smoothness: the drawn progress eases toward the scroll position (frame-rate independent);
 * only transform, clip-path and opacity change; layout is measured on resize, never while
 * scrolling. Clips (360p) stream only for cards that have landed and are on screen; low-end
 * devices and data saver get posters. Reduced motion, short screens and no JavaScript get
 * the grid (carousels on phones) without the sequence.
 */

const N = designs.length; // 12: three rows of four
const PER_ROW = 4;
const ROWS = Math.ceil(N / PER_ROW);

// Timeline in screen-heights of scroll (svh); RUN_SVH must match the CSS height
const RUN_SVH = 200;
const HEAD = [0, 18] as const; // title and description rise in
const ROW_AT = [14, 62, 110]; // each row: cubes pop, then rise into cards
const CARD_POP = 12;
const CARD_POP_STAGGER = 3;
const CARD_RISE = 36;
const CARD_RISE_STAGGER = 5;
// (row three has landed by about 177; then everything holds until the pin releases)
const SMOOTH_MS = 90; // same feel as the sections above

const clipUrl = (id: number, q: 360 | 720) => `https://assets.mixkit.co/videos/${id}/${id}-${q}.mp4`;
const posterUrl = (id: number) => `https://assets.mixkit.co/videos/${id}/${id}-thumb-360-0.jpg`;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const span = (u: number, [a, b]: readonly [number, number]) => clamp01((u - a) / (b - a));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeOutBack = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

function isLowEnd() {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return (
    nav.connection?.saveData === true ||
    (nav.hardwareConcurrency ?? 8) <= 4 ||
    (nav.deviceMemory ?? 8) <= 4 ||
    window.matchMedia("(prefers-reduced-data: reduce)").matches
  );
}

export function DesignShowcase() {
  const sectionRef = useRef<HTMLElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: no-preference) and (min-height: 540px)");
    const update = () => setPinned(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // Video: plays when the card is on screen and has landed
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
    const head = headRef.current;
    const grid = gridRef.current;
    if (!section || !pin || !head || !grid) return;
    const rows = [...grid.querySelectorAll<HTMLElement>(".show__row")];
    const cards = [...grid.querySelectorAll<HTMLElement>(".show__card")];
    const part = (c: HTMLElement, sel: string) => c.querySelector<HTMLElement>(sel)!;
    const cubes = cards.map((c) => part(c, ".show__cube"));
    const texts = cards.map((c) => part(c, ".show__text"));

    const clearAll = () => {
      head.style.opacity = head.style.transform = "";
      rows.forEach((r) => delete r.dataset.swipe);
      cards.forEach((c, i) => {
        c.style.transform = c.style.clipPath = c.style.visibility = "";
        cubes[i].style.opacity = texts[i].style.opacity = "";
      });
    };

    if (!pinned) {
      clearAll();
      ready.current.fill(true);
      cards.forEach((_, i) => syncVideo.current(i));
      return;
    }

    // ---- layout, cached (measured on mount and whenever the page or the stage resizes)
    type Slot = { w: number; h: number; fromX: number; fromY: number };
    let slots: Slot[] = [];
    let cube = 48;
    let sectionTop = 0;
    let run = 1;

    const measure = () => {
      clearAll();
      const pinBox = pin.getBoundingClientRect();
      const W = pin.clientWidth;
      const H = pin.clientHeight;
      const w0 = cards[0].offsetWidth;
      const h0 = cards[0].offsetHeight;
      cube = Math.round(Math.min(64, Math.max(30, Math.min(w0, h0) * 0.26)));
      const cubeY = H - Math.max(28, H * 0.07) - cube / 2;
      // the cubes pop up four abreast across the grid's visible width
      const gridBox = grid.getBoundingClientRect();
      const left = Math.max(0, gridBox.left - pinBox.left);
      const right = Math.min(W, gridBox.right - pinBox.left);
      slots = cards.map((c, i) => {
        const r = c.getBoundingClientRect();
        const j = i % PER_ROW;
        const cx = r.left - pinBox.left + r.width / 2;
        const cy = r.top - pinBox.top + r.height / 2;
        const cubeX = left + ((j + 0.5) * (right - left)) / PER_ROW;
        return { w: c.offsetWidth, h: c.offsetHeight, fromX: cubeX - cx, fromY: cubeY - cy };
      });
      sectionTop = section.getBoundingClientRect().top + window.scrollY;
      run = Math.max(1, section.offsetHeight - window.innerHeight);
      last.fill("");
      lastHead = -1;
      lastSwipe.fill(false);
    };

    // ---- drawing one progress value (writes only what changed)
    const last: string[] = Array(N).fill("");
    const lastSwipe: boolean[] = Array(ROWS).fill(false);
    let lastHead = -1;

    const cardState = (i: number, u: number) => {
      const row = Math.floor(i / PER_ROW);
      const j = i % PER_ROW;
      const at = ROW_AT[row];
      const a = clamp01((u - (at + j * CARD_POP_STAGGER)) / CARD_POP);
      const b = clamp01((u - (at + CARD_POP + j * CARD_RISE_STAGGER)) / CARD_RISE);
      return { a, b };
    };

    const draw = (p: number) => {
      const u = p * RUN_SVH;

      const t = easeOut(span(u, HEAD));
      if (t !== lastHead) {
        lastHead = t;
        head.style.opacity = t.toFixed(3);
        head.style.transform = t >= 1 ? "" : `translate3d(0, ${((1 - t) * 40).toFixed(1)}px, 0)`;
      }

      for (let i = 0; i < N; i++) {
        const { a, b } = cardState(i, u);
        const key = `${a.toFixed(4)}|${b.toFixed(4)}`;
        if (key === last[i]) continue;
        last[i] = key;
        const c = cards[i];
        const s = slots[i];
        const wasReady = ready.current[i];
        ready.current[i] = b >= 1;

        if (a <= 0) {
          c.style.visibility = "hidden";
        } else if (b >= 1) {
          // landed in its own place in the grid (no stacking)
          c.style.visibility = "visible"; // the stylesheet keeps cards hidden until they appear
          c.style.clipPath = c.style.transform = "";
          cubes[i].style.opacity = texts[i].style.opacity = "";
        } else {
          // cube -> card: rises, scales up, clip opens from a rounded square to the full card
          const e = easeInOut(b);
          const side = cube * (b > 0 ? 1 : easeOutBack(a));
          const scale = lerp(0.62, 1, e);
          const hw = lerp(side / (2 * scale), s.w / 2, e);
          const hh = lerp(side / (2 * scale), s.h / 2, e);
          const radius = lerp((side * 0.26) / scale, 0, easeOut(b));
          c.style.visibility = "visible";
          c.style.transform = `translate3d(${(s.fromX * (1 - e)).toFixed(1)}px, ${(s.fromY * (1 - e)).toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
          c.style.clipPath = `inset(${(s.h / 2 - hh).toFixed(1)}px ${(s.w / 2 - hw).toFixed(1)}px round ${radius.toFixed(1)}px)`;
          cubes[i].style.opacity = (1 - clamp01((b - 0.35) / 0.45)).toFixed(3);
          texts[i].style.opacity = clamp01((b - 0.7) / 0.3).toFixed(3);
        }
        if (wasReady !== ready.current[i]) syncVideo.current(i);
      }

      // phones: a row becomes a swipeable carousel once all four of its cards have landed
      // (while they rise it must not clip them)
      for (let r = 0; r < ROWS; r++) {
        const landed = cardState(r * PER_ROW + PER_ROW - 1, u).b >= 1;
        if (landed !== lastSwipe[r]) {
          lastSwipe[r] = landed;
          if (landed) rows[r].dataset.swipe = "";
          else {
            delete rows[r].dataset.swipe;
            rows[r].scrollLeft = 0;
          }
        }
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
      if (Math.abs(target - current) < 0.0003) current = target;
      draw(current);
      raf = current === target ? 0 : requestAnimationFrame(tick);
    };
    const onScroll = () => {
      target = readTarget();
      if (!raf) {
        lastTime = performance.now();
        raf = requestAnimationFrame(tick);
      }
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
    const unwatch = watchLayout([pin, head, grid], onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      unwatch();
      clearAll();
    };
  }, [pinned]);

  return (
    <section
      ref={sectionRef}
      className="show"
      data-theme="dark"
      data-pinned={pinned ? "" : undefined}
      style={{ ["--show-run" as string]: `${RUN_SVH}svh` }}
      aria-labelledby="show-title"
    >
      <div ref={pinRef} className="show__pin">
        <div className="container show__inner">
          <div ref={headRef} className="show__head">
            <p className="show__eyebrow">{showcase.eyebrow}</p>
            <h2 id="show-title" className="show__title">
              {showcase.title}
            </h2>
            <p className="show__desc">{showcase.description}</p>
          </div>

          <div className="show__deck">
            <div className="show__grid" ref={gridRef}>
              {Array.from({ length: ROWS }, (_, r) => (
                <ol key={r} className="show__row" aria-label={designs[r * PER_ROW].area}>
                  {designs.slice(r * PER_ROW, r * PER_ROW + PER_ROW).map((d, j) => {
                    const i = r * PER_ROW + j;
                    return (
                      <li key={d.title} className="show__card">
                        <div className="show__media">
                          <video
                            muted
                            loop
                            playsInline
                            preload="none"
                            data-poster={posterUrl(d.clip)}
                            data-clip={d.clip}
                            aria-hidden="true"
                            tabIndex={-1}
                          />
                          <p className="show__meta">
                            <span>{String(i + 1).padStart(2, "0")}</span>
                            <span>{d.area}</span>
                          </p>
                        </div>
                        <div className="show__text">
                          <h3 className="show__card-title">{d.title}</h3>
                          <p className="show__line">{d.line}</p>
                        </div>
                        <span className="show__cube" aria-hidden="true" />
                      </li>
                    );
                  })}
                </ol>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
