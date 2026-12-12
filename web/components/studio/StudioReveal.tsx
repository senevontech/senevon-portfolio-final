"use client";

import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from "react";
import { games, studio } from "@/lib/content";
import { lazyPosters } from "@/lib/lazyPosters";
import { watchLayout } from "@/lib/watchLayout";
import "./studio-reveal.css";

/*
 * Senevon Studio: the games brand, in electric lime. Once the section fills the screen it
 * pins, and the scroll position plays (scrubbed, so scrolling back reverses it):
 *   Act 1  a small rounded lime square pops up at the bottom; it grows and moves to the
 *          centre; it grows until it covers the screen; the "Senevon Studio" title fades in.
 *   Act 2  the title shrinks into the top-left corner and the subtitle fades in under it
 *          (at 30%); four small black squares pop up at
 *          the bottom, rise and open into the first row of 3:4 gameplay cards; the second
 *          and third rows do the same, each landing on top of the row before, which sinks
 *          back (a three-deep stack, like the video section above).
 *   Act 3  everything leaves upward in layers: the title first, then the subtitle, then the
 *          four card stacks one after another; the screen is left blank lime.
 *   Act 4  the lime divides into a grid of circles: overlapping lime circles (which cover
 *          the screen, so the change is invisible) shrink in a wave from the centre,
 *          leaving lime dots on black.
 *   Act 5  the dots become a 3D globe: each grid dot flies to the nearest point on the
 *          globe's face while the rest of its dots (latitude rings) appear around them;
 *          scrolling turns it, and once formed it spins slowly on its own while on screen.
 *          The circles keep changing size: slow waves of large circles drift over the
 *          surface (and turn with it), and every circle also pulses on its own beat.
 *   Act 6  the globe shrinks and rises into a slot laid out by the stylesheet; the
 *          games.senevon.in link (lime box, sharp corners) wipes up under it, then
 *          "visit the game site" fades in below. Box and line are one link.
 *          Drawn on one canvas (hundreds of dots), whose first frame repeats the grid.
 *   Then   after a short hold the pin releases and the screen slides up.
 * Narrow screens: each row of four lands as a 2 x 2 block.
 *
 * Smoothness: the drawn progress eases toward the scroll position (frame-rate independent);
 * the lime square only moves and scales (never repainted); cards change only transform,
 * clip-path and opacity; layout is measured on resize, never while scrolling. Clips (360p)
 * stream only for cards that have landed, are on screen and are not covered; low-end
 * devices and data saver get posters. Reduced motion, short screens and no JavaScript get
 * a static lime section with the title and a plain grid.
 */

const N = games.length; // 12: three rows of four
const PER_ROW = 4;
const ROWS = Math.ceil(N / PER_ROW);

// Timeline in steps; PACE turns steps into scroll: one step = PACE screen-heights (svh).
// Lower PACE = less scrolling for the whole sequence (the section's height follows it).
const RUN_STEPS = 880;
const PACE = 0.45; // about 4 screens of scrolling for everything
const RUN_SVH = Math.round(RUN_STEPS * PACE);
const POP = [0, 14] as const; // lime square appears at the bottom
const RISE = [20, 70] as const; // grows and moves to the centre
const FILL = [80, 128] as const; // grows to cover the screen
const TITLE = [136, 164] as const; // title fades in
const SHRINK = [176, 214] as const; // title shrinks into the top-left corner
const SUBTITLE = [200, 226] as const; // subtitle fades in under it
const SUBTITLE_OPACITY = 0.3;
const ROW_AT = [222, 304, 386]; // each row: cubes pop, then rise into cards
const CARD_POP = 14;
const CARD_POP_STAGGER = 4;
const CARD_RISE = 44;
const CARD_RISE_STAGGER = 6;
const EXIT_TITLE = [476, 512] as const; // act 3: the title leaves first,
const EXIT_SUBTITLE = [486, 524] as const; // then the subtitle,
const EXIT_CARDS_AT = 498; // then the card stacks, column by column
const EXIT_CARD = 42;
const EXIT_CARD_STAGGER = 7;
// (from about 561 to 578 the screen stays blank lime)
const DIVIDE = [578, 636] as const; // act 4: the lime divides into circles on black
const DIVIDE_WAVE = 0.4; // share of DIVIDE spent on the centre-out wave
const DOT_END = 0.62; // final circle diameter, as a share of the grid cell
// (from 636 to 644 the circles hold)
const GLOBE = [644, 712] as const; // act 5: the circles become a 3D globe
const GLOBE_TILT = -0.32; // radians: tipped toward the viewer
const GLOBE_ROT0 = 0.6; // radians: rotation as it forms
const GLOBE_ROT_PER_STEP = 0.018; // scrolling turns it
const GLOBE_SPIN = 0.18; // radians a second once formed (only while on screen)
const GLOBE_SIZE_MIN = 0.28; // each dot's size swings between these (x its depth size):
const GLOBE_SIZE_MAX = 2.3; //   waves of large circles drift over the surface
const GLOBE_PULSE = 1; // speed of the size waves (1 = normal)
// (from 712 to 724 the globe holds, turning with the scroll)
const GLOBE_SHRINK = [724, 772] as const; // act 6: the globe shrinks and rises into its slot,
const LINK = [784, 822] as const; // the games.senevon.in link wipes up under it,
const VISIT = [832, 860] as const; // then "visit the game site" appears
// (from 860 to 880 everything holds, then the pin releases)
const hash = (i: number) => {
  const x = Math.sin(i * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};
const SMOOTH_MS = 90; // same feel as the video section above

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

export function StudioReveal() {
  const sectionRef = useRef<HTMLElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const shapeRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const eyebrowRef = useRef<HTMLParagraphElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const subtitleRef = useRef<HTMLParagraphElement>(null);
  const gridRef = useRef<HTMLOListElement>(null);
  const dotsRef = useRef<HTMLDivElement>(null);
  const globeRef = useRef<HTMLCanvasElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: no-preference) and (min-height: 540px)");
    const update = () => setPinned(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // Video: plays when the card is on screen, has landed and is not covered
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
    const shape = shapeRef.current;
    const content = contentRef.current;
    const eyebrow = eyebrowRef.current;
    const title = titleRef.current;
    const grid = gridRef.current;
    const subtitle = subtitleRef.current;
    const dots = dotsRef.current;
    const globe = globeRef.current;
    const gctx = globe?.getContext("2d");
    const end = endRef.current;
    const slot = end?.querySelector<HTMLElement>(".studio__slot");
    const link = end?.querySelector<HTMLElement>(".studio__link");
    const linkText = end?.querySelector<HTMLElement>(".studio__link-text");
    const visit = end?.querySelector<HTMLElement>(".studio__visit");
    if (
      !section || !pin || !shape || !content || !eyebrow || !title || !grid || !subtitle || !dots || !globe || !gctx ||
      !end || !slot || !link || !linkText || !visit
    )
      return;
    const cards = [...grid.children] as HTMLElement[];
    const part = (c: HTMLElement, sel: string) => c.querySelector<HTMLElement>(sel)!;
    const cubes = cards.map((c) => part(c, ".studio__cube"));
    const shades = cards.map((c) => part(c, ".studio__shade"));
    const texts = cards.map((c) => part(c, ".studio__text"));

    const clearAll = () => {
      shape.style.transform = shape.style.visibility = shape.style.width = shape.style.height = "";
      content.style.opacity = content.style.transform = "";
      eyebrow.style.opacity = title.style.transform = "";
      subtitle.style.opacity = subtitle.style.transform = "";
      delete pin.dataset.covered;
      delete pin.dataset.divided;
      dots.style.visibility = "";
      globe.style.visibility = "";
      end.style.visibility = link.style.clipPath = link.style.transform = linkText.style.transform = "";
      visit.style.visibility = visit.style.opacity = visit.style.transform = "";
      cards.forEach((c, i) => {
        c.style.transform = c.style.clipPath = c.style.visibility = "";
        cubes[i].style.opacity = shades[i].style.opacity = texts[i].style.opacity = "";
      });
    };

    if (!pinned) {
      clearAll();
      ready.current.fill(true);
      cards.forEach((_, i) => syncVideo.current(i));
      return;
    }

    // ---- layout, cached (measured on mount and whenever the page or the stage resizes)
    let W = 1;
    let H = 1;
    let cube = 56; // act 1 square at the start
    let mid = 300; // act 1 square at the centre
    let full = 2000; // act 1 square whose rounded corners clear the screen
    let shrinkScale = 0.3; // act 2 title size relative to act 1
    let shrinkDy = 0;
    let cardCube = 48; // act 2 squares
    let titleExit = 200; // act 3: how far each layer travels to clear the top of the screen
    let subtitleExit = 400;
    let cardExit = 900;
    // act 4 circles: each one's delay in the centre-out wave and its final scale
    let dotEls: HTMLElement[] = [];
    let dotDelay: number[] = [];
    let dotEnd = 0.5;
    let dotX: number[] = [];
    let dotY: number[] = [];
    let dotR = 20; // grid circle radius at the end of act 4
    // act 5 globe: unit vectors of its dots, the grid dot assigned to each (or -1)
    let gx3: Float32Array = new Float32Array(0);
    let gy3: Float32Array = new Float32Array(0);
    let gz3: Float32Array = new Float32Array(0);
    let fromDot: Int16Array = new Int16Array(0);
    let gR = 300; // globe radius, px
    let gDot = 6; // globe dot radius at the front, px
    let dpr = 1;
    // act 6: where the globe ends up (centre y and scale), from the stylesheet's slot
    let endCy = 300;
    let endScale = 0.6;
    type Slot = { w: number; h: number; fromX: number; fromY: number };
    let slots: Slot[] = [];
    let sectionTop = 0;
    let run = 1;

    const measure = () => {
      clearAll();
      W = pin.clientWidth;
      H = pin.clientHeight;
      const m = Math.min(W, H);
      cube = Math.round(Math.min(72, Math.max(44, m * 0.09)));
      mid = Math.round(m * 0.42);
      full = Math.ceil(Math.hypot(W, H) * 1.02);
      shape.style.width = shape.style.height = `${full}px`;

      // title: shrink into the top-left corner, to about the size of a section heading
      const pinBox = pin.getBoundingClientRect();
      const tBox = title.getBoundingClientRect();
      const fontPx = parseFloat(getComputedStyle(title).fontSize) || 100;
      const targetPx = Math.min(52, Math.max(26, m * 0.05));
      shrinkScale = targetPx / fontPx;
      const shrinkTop = Math.max(28, H * 0.075);
      shrinkDy = shrinkTop - (tBox.top - pinBox.top);
      // the act 2 stage starts just under the shrunken title (subtitle, then the cards)
      pin.style.setProperty("--studio-head", `${Math.round(shrinkTop + tBox.height * shrinkScale + Math.max(12, H * 0.02))}px`);
      titleExit = shrinkTop + tBox.height * shrinkScale + 40;

      // cards: squares start four abreast at the bottom, whatever the grid layout
      const gBox = grid.getBoundingClientRect();
      const gx = gBox.left - pinBox.left;
      const gy = gBox.top - pinBox.top;
      subtitleExit = subtitle.getBoundingClientRect().bottom - pinBox.top + 40;
      cardExit = gy + gBox.height + 120; // includes the rows peeking out behind
      const w0 = cards[0].offsetWidth;
      const h0 = cards[0].offsetHeight;
      cardCube = Math.round(Math.min(64, Math.max(30, Math.min(w0, h0) * 0.24)));
      const cubeY = H - Math.max(28, H * 0.07) - cardCube / 2;
      // the squares sit four abreast across the cards' full span, whatever the layout
      const spanL = Math.min(...cards.map((c) => c.offsetLeft));
      const spanR = Math.max(...cards.map((c) => c.offsetLeft + c.offsetWidth));
      slots = cards.map((c, i) => {
        const j = i % PER_ROW;
        const cx = gx + c.offsetLeft + c.offsetWidth / 2;
        const cy = gy + c.offsetTop + c.offsetHeight / 2;
        const cubeX = gx + spanL + ((j + 0.5) * (spanR - spanL)) / PER_ROW;
        return { w: c.offsetWidth, h: c.offsetHeight, fromX: cubeX - cx, fromY: cubeY - cy };
      });

      // act 4: a grid of circles, centred, each big enough to cover its whole cell
      const cell = Math.max(64, Math.round(m / 5));
      const cols = Math.ceil(W / cell) + (Math.ceil(W / cell) % 2 === 0 ? 1 : 0);
      const rows = Math.ceil(H / cell) + (Math.ceil(H / cell) % 2 === 0 ? 1 : 0);
      const cover = Math.ceil(cell * Math.SQRT2) + 2;
      const ox = (W - cols * cell) / 2;
      const oy = (H - rows * cell) / 2;
      const maxDist = Math.hypot((cols * cell) / 2, (rows * cell) / 2);
      dotEls = [];
      dotDelay = [];
      for (let r = 0; r < rows; r++) {
        for (let q = 0; q < cols; q++) {
          const el = document.createElement("span");
          const x = ox + (q + 0.5) * cell;
          const y = oy + (r + 0.5) * cell;
          el.style.cssText = `left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;width:${cover}px;height:${cover}px;margin:${-cover / 2}px 0 0 ${-cover / 2}px`;
          dotEls.push(el);
          dotDelay.push((Math.hypot(x - W / 2, y - H / 2) / maxDist) * DIVIDE_WAVE);
        }
      }
      dots.replaceChildren(...dotEls);
      dotEnd = (cell * DOT_END) / cover;
      dotR = (cell * DOT_END) / 2;
      dotX = [];
      dotY = [];
      for (let r = 0; r < rows; r++)
        for (let q = 0; q < cols; q++) {
          dotX.push(ox + (q + 0.5) * cell);
          dotY.push(oy + (r + 0.5) * cell);
        }
      lastDivide = -1;

      // act 5: a globe of latitude rings, the grid dots assigned to its nearest face points
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      globe.width = Math.round(W * dpr);
      globe.height = Math.round(H * dpr);
      gR = m * 0.38;
      const small = W < 720;
      const rings = small ? 13 : 15;
      const perEquator = small ? 36 : 48;
      gDot = Math.max(2.2, gR * (small ? 0.028 : 0.022));
      const xs: number[] = [];
      const ys: number[] = [];
      const zs: number[] = [];
      for (let k = 0; k < rings; k++) {
        const lat = ((-84 + (k * 168) / (rings - 1)) * Math.PI) / 180;
        const count = Math.max(4, Math.round(Math.cos(lat) * perEquator));
        for (let n = 0; n < count; n++) {
          const lon = ((n + (k % 2) * 0.5) / count) * Math.PI * 2;
          xs.push(Math.cos(lat) * Math.sin(lon));
          ys.push(Math.sin(lat));
          zs.push(Math.cos(lat) * Math.cos(lon));
        }
      }
      gx3 = Float32Array.from(xs);
      gy3 = Float32Array.from(ys);
      gz3 = Float32Array.from(zs);
      fromDot = new Int16Array(xs.length).fill(-1);
      // greedy: each grid dot takes the nearest free point on the face, as projected at the start
      const cosR = Math.cos(GLOBE_ROT0);
      const sinR = Math.sin(GLOBE_ROT0);
      const cosT = Math.cos(GLOBE_TILT);
      const sinT = Math.sin(GLOBE_TILT);
      const face: { i: number; x: number; y: number }[] = [];
      for (let i = 0; i < xs.length; i++) {
        const x1 = xs[i] * cosR + zs[i] * sinR;
        const z1 = -xs[i] * sinR + zs[i] * cosR;
        const y2 = ys[i] * cosT - z1 * sinT;
        const z2 = ys[i] * sinT + z1 * cosT;
        if (z2 > 0.15) face.push({ i, x: W / 2 + gR * x1, y: H / 2 - gR * y2 });
      }
      const order = dotX.map((_, k) => k).sort((a2, b2) => Math.hypot(dotX[a2] - W / 2, dotY[a2] - H / 2) - Math.hypot(dotX[b2] - W / 2, dotY[b2] - H / 2));
      for (const k of order) {
        let best = -1;
        let bestD = Infinity;
        for (let f = 0; f < face.length; f++) {
          if (fromDot[face[f].i] !== -1) continue;
          const d2 = (face[f].x - dotX[k]) ** 2 + (face[f].y - dotY[k]) ** 2;
          if (d2 < bestD) {
            bestD = d2;
            best = face[f].i;
          }
        }
        if (best >= 0) fromDot[best] = k;
      }

      // act 6: the slot above the link sets the globe's final size and height
      const pinTop = pin.getBoundingClientRect().top;
      const sr = slot.getBoundingClientRect();
      endCy = sr.top - pinTop + sr.height / 2;
      endScale = Math.min(1, sr.height / (2 * gR));
      lastEnd = "";

      sectionTop = section.getBoundingClientRect().top + window.scrollY;
      run = Math.max(1, section.offsetHeight - window.innerHeight);
      lastAct = "";
      last.fill("");
      globeOn = false;
    };

    // ---- drawing one progress value (writes only what changed)
    let lastAct = "";
    let lastDivide = -1;
    let lastEnd = "";
    let globeOn = false;
    let globeU = 0; // scroll position the globe was last drawn for
    let globeG = 0; // how formed it is (0..1)
    let spin = 0; // radians added by the idle spin
    let clock = 0; // seconds of globe animation (drives the size waves)
    let spinRaf = 0;
    let spinLast = 0;
    let onScreen = true;
    const last: string[] = Array(N).fill("");

    // ---- act 5: draw the globe (canvas): back dots first, dimmer and smaller
    const renderGlobe = () => {
      const g = globeG;
      const rot = GLOBE_ROT0 + Math.max(0, globeU - GLOBE[0]) * GLOBE_ROT_PER_STEP + spin;
      const cosR = Math.cos(rot);
      const sinR = Math.sin(rot);
      const cosT = Math.cos(GLOBE_TILT);
      const sinT = Math.sin(GLOBE_TILT);
      gctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      gctx.clearRect(0, 0, W, H);
      gctx.fillStyle = "#a8ff05";
      const BUCKETS = 8;
      const paths: Path2D[] = Array.from({ length: BUCKETS }, () => new Path2D());
      const t = clock * GLOBE_PULSE;
      // act 6: shrinks and rises into its slot above the link
      const sh = easeInOut(span(globeU, GLOBE_SHRINK));
      const sc = lerp(1, endScale, sh);
      const R = gR * sc;
      const cx = W / 2;
      const cy = lerp(H / 2, endCy, sh);
      const dotSc = sc ** 0.8; // circles shrink a little less than the globe, so they stay legible
      for (let i = 0; i < gx3.length; i++) {
        const px = gx3[i];
        const py = gy3[i];
        const pz = gz3[i];
        const x1 = px * cosR + pz * sinR;
        const z1 = -px * sinR + pz * cosR;
        const y2 = py * cosT - z1 * sinT;
        const z2 = py * sinT + z1 * cosT; // -1 (back) .. 1 (front)
        const depth = (z2 + 1) / 2;
        let x = cx + R * x1;
        let y = cy - R * y2;
        // size: two slow waves travelling over the surface (in the globe's own coordinates,
        // so they turn with it) plus each circle's own pulse; the power curve keeps most
        // circles small with a few swelling large
        const wave =
          0.42 * Math.sin(3.1 * px + 2.3 * py - 1.7 * pz + t * 1.25) +
          0.34 * Math.sin(-2.2 * px + 1.4 * py + 3.6 * pz - t * 0.85) +
          0.24 * Math.sin(t * (1.6 + hash(i + 31) * 1.4) + hash(i) * 6.283);
        const f = Math.pow(clamp01(0.5 + 0.5 * wave), 1.5);
        const size = lerp(GLOBE_SIZE_MIN, GLOBE_SIZE_MAX, f);
        let r = gDot * lerp(0.5, 1, depth) * size * dotSc;
        let alpha = lerp(0.16, 1, depth * depth);
        const k = fromDot[i];
        if (k >= 0) {
          // a grid dot flying in: from its place in the grid to its place on the globe
          const e = easeInOut(clamp01(g / 0.6));
          x = lerp(dotX[k], x, e);
          y = lerp(dotY[k], y, e);
          r = lerp(dotR, r, e);
          alpha = lerp(1, alpha, e);
        } else {
          // the rest of the globe appears around them
          const e = easeOut(clamp01((g - 0.3 - hash(i) * 0.35) / 0.35));
          if (e <= 0) continue;
          r *= e;
        }
        const bucket = Math.min(BUCKETS - 1, Math.floor(alpha * BUCKETS));
        paths[bucket].moveTo(x + r, y);
        paths[bucket].arc(x, y, r, 0, Math.PI * 2);
      }
      for (let b2 = 0; b2 < BUCKETS; b2++) {
        gctx.globalAlpha = (b2 + 0.5) / BUCKETS;
        if (b2 === BUCKETS - 1) gctx.globalAlpha = 1;
        gctx.fill(paths[b2]);
      }
      gctx.globalAlpha = 1;
    };

    // the globe animates while it is shown, on screen and the tab visible: the size waves
    // run from the start, the idle spin only once it has formed
    // (touch screens draw it at most 30 times a second: smooth enough for a slow spin, half the work)
    const spinEvery = window.matchMedia("(hover: none) and (pointer: coarse)").matches ? 32 : 0;
    let spinDrawn = 0;
    const spinTick = (now: number) => {
      const dt = Math.min(64, now - spinLast || 16);
      spinLast = now;
      clock += dt / 1000;
      if (globeG >= 1) spin += (GLOBE_SPIN * dt) / 1000;
      if (now - spinDrawn >= spinEvery - 1) {
        spinDrawn = now;
        renderGlobe();
      }
      spinRaf = requestAnimationFrame(spinTick);
    };
    const syncSpin = () => {
      const want = globeOn && onScreen && !document.hidden;
      if (want && !spinRaf) {
        spinLast = performance.now();
        spinRaf = requestAnimationFrame(spinTick);
      } else if (!want && spinRaf) {
        cancelAnimationFrame(spinRaf);
        spinRaf = 0;
      }
    };
    const io = new IntersectionObserver((entries) => {
      onScreen = entries[0]?.isIntersecting ?? true;
      syncSpin();
    });
    io.observe(section);
    document.addEventListener("visibilitychange", syncSpin);

    const cardState = (i: number, u: number) => {
      const row = Math.floor(i / PER_ROW);
      const j = i % PER_ROW;
      const at = ROW_AT[row];
      const a = clamp01((u - (at + j * CARD_POP_STAGGER)) / CARD_POP);
      const b = clamp01((u - (at + CARD_POP + j * CARD_RISE_STAGGER)) / CARD_RISE);
      return { a, b };
    };

    const draw = (p: number) => {
      const u = p * RUN_STEPS;

      // Act 1: the lime square, the title
      const a = span(u, POP);
      const b = easeInOut(span(u, RISE));
      const c = easeInOut(span(u, FILL));
      const t = easeOut(span(u, TITLE));
      const s = easeInOut(span(u, SHRINK));
      const st = easeOut(span(u, SUBTITLE));
      const xt = easeInOut(span(u, EXIT_TITLE));
      const xs = easeInOut(span(u, EXIT_SUBTITLE));
      const actKey = `${a.toFixed(4)}|${b.toFixed(4)}|${c.toFixed(4)}|${t.toFixed(3)}|${s.toFixed(4)}|${st.toFixed(3)}|${xt.toFixed(4)}|${xs.toFixed(4)}|${u >= DIVIDE[0] ? 1 : 0}`;
      if (actKey !== lastAct) {
        lastAct = actKey;
        if (a <= 0) {
          shape.style.visibility = "hidden";
        } else {
          shape.style.visibility = "visible"; // the stylesheet starts it hidden
          const dy = (H - Math.max(32, H * 0.08) - cube / 2 - H / 2) * (1 - b);
          const side =
            c > 0 ? mid * (full / mid) ** c : b > 0 ? cube * (mid / cube) ** b : cube * easeOutBack(a);
          shape.style.transform = `translate(-50%, -50%) translate3d(0, ${dy.toFixed(1)}px, 0) scale(${(side / full).toFixed(5)})`;
        }
        if (c >= 1) pin.dataset.covered = "";
        else delete pin.dataset.covered;
        if (u >= DIVIDE[0]) shape.style.visibility = "hidden"; // the circles have taken over

        content.style.opacity = t.toFixed(3);
        content.style.transform = t >= 1 ? "" : `translate3d(0, ${((1 - t) * 40).toFixed(1)}px, 0)`;
        eyebrow.style.opacity = s > 0 ? (1 - clamp01(s * 2.5)).toFixed(3) : "";
        title.style.transform =
          s > 0
            ? `translate3d(0, ${(shrinkDy * s - titleExit * xt).toFixed(1)}px, 0) scale(${lerp(1, shrinkScale, s).toFixed(4)})`
            : "";
        subtitle.style.opacity = (SUBTITLE_OPACITY * st).toFixed(3);
        const subY = (1 - st) * 24 - subtitleExit * xs;
        subtitle.style.transform = subY === 0 ? "" : `translate3d(0, ${subY.toFixed(1)}px, 0)`;
      }

      // Act 4: the lime divides into circles on black
      const v = span(u, DIVIDE);
      if (v !== lastDivide) {
        lastDivide = v;
        if (v <= 0) {
          dots.style.visibility = "";
          delete pin.dataset.divided;
        } else {
          dots.style.visibility = "visible"; // the stylesheet starts it hidden
          pin.dataset.divided = ""; // black behind the circles
          for (let k = 0; k < dotEls.length; k++) {
            const e = easeInOut(clamp01((v - dotDelay[k]) / (1 - DIVIDE_WAVE)));
            dotEls[k].style.transform = `scale(${lerp(1, dotEnd, e).toFixed(4)})`;
          }
        }
      }

      // the header's ink: lime while the lime fills the screen, black otherwise
      const themeNow = pin.dataset.covered !== undefined && pin.dataset.divided === undefined ? "lime" : "dark";
      if (section.dataset.theme !== themeNow) section.dataset.theme = themeNow;

      // Act 5: the globe
      const gNow = span(u, GLOBE);
      const on = u >= GLOBE[0];
      if (on !== globeOn) {
        globeOn = on;
        globe.style.visibility = on ? "visible" : "";
        dots.style.visibility = on ? "hidden" : v > 0 ? "visible" : "";
      }
      if (on && (gNow !== globeG || u !== globeU)) {
        globeG = gNow;
        globeU = u;
        if (!spinRaf) renderGlobe();
      }
      syncSpin();

      // Act 6: the link wipes up in its lime box (text rising inside), then the line under it
      const lk = span(u, LINK);
      const vc = easeOut(span(u, VISIT));
      const endKey = `${lk.toFixed(4)}|${vc.toFixed(3)}`;
      if (endKey !== lastEnd) {
        lastEnd = endKey;
        end.style.visibility = lk > 0 ? "visible" : ""; // the stylesheet starts it hidden
        const e = easeInOut(lk);
        link.style.clipPath = e >= 1 ? "none" : `inset(${((1 - e) * 100).toFixed(2)}% 0 0 0)`;
        link.style.transform = `translate3d(0, ${((1 - e) * 40).toFixed(1)}px, 0)`;
        const te = easeOut(clamp01((lk - 0.2) / 0.8));
        linkText.style.transform = `translate3d(0, ${((1 - te) * 75).toFixed(1)}%, 0)`;
        visit.style.visibility = vc > 0 ? "visible" : "";
        visit.style.opacity = vc.toFixed(3);
        visit.style.transform = `translate3d(0, ${((1 - vc) * 18).toFixed(1)}px, 0)`;
      }

      // Act 2: the cards
      for (let i = 0; i < N; i++) {
        const { a: ca, b: cb } = cardState(i, u);
        // how deep this card is buried under the rows that land on it (0 to 2)
        let d = 0;
        for (let r = Math.floor(i / PER_ROW) + 1; r < ROWS; r++) d += easeInOut(cardState(r * PER_ROW + (i % PER_ROW), u).b);
        if (d < 0.0005) d = 0; // the eased tail: exactly flat, so the cached key cannot hide it
        // act 3: the whole stack in this column leaves upward, columns one after another
        const j = i % PER_ROW;
        const x = easeInOut(clamp01((u - (EXIT_CARDS_AT + j * EXIT_CARD_STAGGER)) / EXIT_CARD));
        const exitY = x > 0 ? `translate3d(0, ${(-cardExit * x).toFixed(1)}px, 0) ` : "";
        const key = `${ca.toFixed(4)}|${cb.toFixed(4)}|${d.toFixed(4)}|${x.toFixed(4)}`;
        if (key === last[i]) continue;
        last[i] = key;

        const card = cards[i];
        const sl = slots[i];
        const wasReady = ready.current[i];
        ready.current[i] = cb >= 1 && d < 0.4;

        if (ca <= 0) {
          card.style.visibility = "hidden";
        } else if (cb >= 1) {
          card.style.visibility = "visible";
          card.style.clipPath = "";
          cubes[i].style.opacity = texts[i].style.opacity = "";
          if (d > 0) {
            card.style.transform = `${exitY}perspective(1200px) translate3d(0, ${(-d * 0.075 * sl.h).toFixed(1)}px, ${(-d * 95).toFixed(1)}px)`;
            shades[i].style.opacity = Math.min(0.8, d * 0.42).toFixed(3);
          } else {
            card.style.transform = exitY;
            shades[i].style.opacity = "";
          }
        } else {
          // black square -> card: rises, scales up, clip opens from a rounded square
          const e = easeInOut(cb);
          const side = cardCube * (cb > 0 ? 1 : easeOutBack(ca));
          const scale = lerp(0.62, 1, e);
          const hw = lerp(side / (2 * scale), sl.w / 2, e);
          const hh = lerp(side / (2 * scale), sl.h / 2, e);
          const radius = lerp((side * 0.26) / scale, 0, easeOut(cb));
          card.style.visibility = "visible"; // the stylesheet starts cards hidden
          card.style.transform = `translate3d(${(sl.fromX * (1 - e)).toFixed(1)}px, ${(sl.fromY * (1 - e)).toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
          card.style.clipPath = `inset(${(sl.h / 2 - hh).toFixed(1)}px ${(sl.w / 2 - hw).toFixed(1)}px round ${radius.toFixed(1)}px)`;
          cubes[i].style.opacity = (1 - clamp01((cb - 0.35) / 0.45)).toFixed(3);
          texts[i].style.opacity = clamp01((cb - 0.7) / 0.3).toFixed(3);
          shades[i].style.opacity = "";
        }
        if (wasReady !== ready.current[i]) syncVideo.current(i);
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
    // re-measure when anything measured changes size, e.g. the title re-wrapping when the
    // web font arrives or the stylesheet changes (no window resize happens then)
    const unwatch = watchLayout([pin, title, subtitle, grid, end], onResize);
    return () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(spinRaf);
      io.disconnect();
      document.removeEventListener("visibilitychange", syncSpin);
      window.removeEventListener("scroll", onScroll);
      unwatch();
      clearAll();
    };
  }, [pinned]);

  return (
    <section
      ref={sectionRef}
      className="studio"
      data-theme={pinned ? "dark" : "lime"}
      style={{ "--studio-run": `${RUN_SVH}svh` } as CSSProperties}
      data-pinned={pinned ? "" : undefined}
      aria-labelledby="studio-title"
    >
      <div ref={pinRef} className="studio__pin">
        <div ref={shapeRef} className="studio__shape" aria-hidden="true" />
        <div className="studio__layer">
          <div ref={contentRef} className="container studio__content">
            <p ref={eyebrowRef} className="studio__eyebrow">
              {studio.eyebrow}
            </p>
            <h2 ref={titleRef} id="studio-title" className="studio__title">
              {studio.name}
            </h2>
          </div>

          <div className="container studio__stage">
            <p ref={subtitleRef} className="studio__subtitle">
              {studio.subtitle}
            </p>
            <div className="studio__deck">
              <ol className="studio__grid" ref={gridRef}>
                {games.map((g, i) => (
                  <li key={g.title} className="studio__card">
                    <div className="studio__media">
                      <video
                        muted
                        loop
                        playsInline
                        preload="none"
                        data-poster={posterUrl(g.clip)}
                        data-clip={g.clip}
                        aria-hidden="true"
                        tabIndex={-1}
                      />
                      <p className="studio__meta">
                        <span>{String(i + 1).padStart(2, "0")}</span>
                        <span>{g.area}</span>
                      </p>
                    </div>
                    <div className="studio__text">
                      <h3 className="studio__card-title">{g.title}</h3>
                      <p className="studio__line">{g.line}</p>
                    </div>
                    <span className="studio__shade" aria-hidden="true" />
                    <span className="studio__cube" aria-hidden="true" />
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
        <div ref={dotsRef} className="studio__dots" aria-hidden="true" />
        <canvas ref={globeRef} className="studio__globe" aria-hidden="true" />
        <div ref={endRef} className="studio__end">
          <span className="studio__slot" aria-hidden="true" />
          <a className="studio__site" href={studio.site.href} target="_blank" rel="noopener">
            <span className="studio__link">
              <span className="studio__link-text">{studio.site.label}</span>
            </span>
            <span className="studio__visit">
              {studio.site.cta}
              <span className="studio__arrow" aria-hidden="true">
                ↗
              </span>
            </span>
          </a>
        </div>
      </div>
    </section>
  );
}
