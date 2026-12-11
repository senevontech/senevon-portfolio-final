"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ContactButton } from "@/components/SiteModals";
import { site } from "@/lib/content";
import { trackLoad } from "@/lib/loading";
import "./scroll-hero.css";
import { watchLayout } from "@/lib/watchLayout";

/*
 * Scroll-story hero. The section is several screens tall; its inner frame stays pinned
 * while the scroll position scrubs a rendered image sequence on a canvas:
 *   0 wireframe city  1 spark + neon at the base  2 neon climbs every building
 *   3 materials and light arrive  4 the Senevon tower's LED skin powers on
 * Frames download progressively (first frame, stage frames, then the gaps). Smoothness:
 * the playhead glides toward the scroll position (frame-rate independent), the two frames
 * either side of it are blended so motion never steps, frames are decoded off the main
 * thread (ImageBitmap) in a window around the playhead, and the canvas is never larger
 * than the frames. Scrolling never reads layout.
 * Reduced motion / no JavaScript: a single screen with the final frame as a still.
 */

const FRAMES = 120;
// Bump when the frames are re-rendered: same file names, so browsers must not reuse old ones
const FILM = "orange-2";

const SETS = {
  wide: { dir: "/hero/scroll/desktop", poster: `/hero/scroll/poster-desktop.jpg?v=${FILM}` },
  tall: { dir: "/hero/scroll/mobile", poster: `/hero/scroll/poster-mobile.jpg?v=${FILM}` }
} as const;
const TALL_QUERY = "(max-aspect-ratio: 4/5)";
// Frames the splash curtain waits for: the load order spreads these across the whole film
const SPLASH_FRAMES = 24;
const SMOOTH_MS = 90; // easing time constant for the playhead, matched to the reel section
// Stage boundaries as scroll progress (rendered frames 1, 60, 120, 180, 240 of 240)
const STAGE_AT = [0, 59 / 239, 119 / 239, 179 / 239, 1];

const STAGES = [
  { n: "01", name: "Blueprint", line: "Every system starts as structure." },
  { n: "02", name: "Spark", line: "One idea, ignited at the base." },
  { n: "03", name: "Signal", line: "It runs through everything." },
  { n: "04", name: "Material", line: "Then it becomes real." },
  { n: "05", name: "Presence", line: "And impossible to miss." }
];

const frameUrl = (dir: string, i: number) => `${dir}/${String(i + 1).padStart(3, "0")}.webp?v=${FILM}`;

/** Load order: first, last, stage frames, then halving strides so coverage grows evenly. */
function loadOrder(): number[] {
  const seen = new Set<number>();
  const order: number[] = [];
  const push = (i: number) => {
    if (i >= 0 && i < FRAMES && !seen.has(i)) {
      seen.add(i);
      order.push(i);
    }
  };
  push(0);
  STAGE_AT.forEach((p) => push(Math.round(p * (FRAMES - 1))));
  for (let step = 16; step >= 1; step /= 2) for (let i = 0; i < FRAMES; i += step) push(i);
  return order;
}

/** Stage s plays while progress runs from STAGE_AT[s - 1] to STAGE_AT[s]; 0 is the intro. */
function stageFor(p: number) {
  if (p < 0.02) return 0;
  for (let s = 1; s < STAGE_AT.length; s++) if (p <= STAGE_AT[s]) return s;
  return STAGE_AT.length - 1;
}

export function ScrollHero() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [variant, setVariant] = useState<keyof typeof SETS>("wide");
  const [animated, setAnimated] = useState(false); // false until JS confirms motion is OK
  const [stage, setStage] = useState(0);
  const [done, setDone] = useState(false);
  const [loaded, setLoaded] = useState(0);

  // The splash curtain counts the first frames of the film
  const reportLoad = useRef<(f: number) => void>(() => {});

  // Variant + reduced motion
  useEffect(() => {
    reportLoad.current = trackLoad("hero-frames", 3);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) reportLoad.current(1); // still image only
    const tall = window.matchMedia(TALL_QUERY);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setVariant(tall.matches ? "tall" : "wide");
      setAnimated(!motion.matches);
    };
    sync();
    tall.addEventListener("change", sync);
    motion.addEventListener("change", sync);
    return () => {
      tall.removeEventListener("change", sync);
      motion.removeEventListener("change", sync);
    };
  }, []);

  // Frames, scroll and drawing
  useEffect(() => {
    if (!animated) return;
    const section = sectionRef.current;
    const canvas = canvasRef.current;
    if (!section || !canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    const { dir } = SETS[variant];
    const nav = navigator as Navigator & { deviceMemory?: number };
    // Decoded frames kept at once (each is ~3.7-5.8 MB of pixels): a window around the playhead
    const BUDGET = (nav.deviceMemory ?? 8) <= 4 ? 14 : 28;
    const PAD = Math.floor(BUDGET / 2) - 1;
    const canBitmap = typeof createImageBitmap === "function";

    type Frame = ImageBitmap | HTMLImageElement;
    const blobs: (Blob | null)[] = new Array(FRAMES).fill(null);
    const frames: (Frame | null)[] = new Array(FRAMES).fill(null);
    const decoding = new Set<number>();
    let decodedCount = 0;
    let cancelled = false;
    let fetched = 0;
    let settled = 0; // fetches finished, loaded or not

    let sectionTop = 0;
    let run = 1;
    let target = 0; // frame position wanted by the scroll (float)
    let shown = 0; // frame position on screen, gliding toward target (float)
    let drawnKey = "";
    let raf = 0;
    let lastTime = 0;
    let stageNow = -1;
    let doneNow = false;

    // ---- decoding off the main thread, in a window around the playhead
    const release = (f: Frame) => {
      if ("close" in f) f.close();
    };
    const decode = async (blob: Blob): Promise<Frame> => {
      if (canBitmap) return createImageBitmap(blob);
      const img = new Image();
      const url = URL.createObjectURL(blob);
      img.src = url;
      try {
        await img.decode();
      } finally {
        URL.revokeObjectURL(url);
      }
      return img;
    };
    // distance from frame i to the stretch the playhead is travelling over
    const distance = (i: number) => {
      const lo = Math.min(shown, target);
      const hi = Math.max(shown, target);
      return i < lo ? lo - i : i > hi ? i - hi : 0;
    };
    const pump = () => {
      if (cancelled) return;
      // drop frames that fell far behind the playhead
      if (decodedCount > BUDGET) {
        const far = frames
          .map((f, i) => (f ? i : -1))
          .filter((i) => i >= 0)
          .sort((a, b) => distance(b) - distance(a));
        for (const i of far) {
          if (decodedCount <= BUDGET || distance(i) <= PAD) break;
          release(frames[i]!);
          frames[i] = null;
          decodedCount--;
        }
      }
      // decode what the playhead will need, nearest the target first
      const t = Math.round(target);
      const dir = target >= shown ? 1 : -1;
      const wanted: number[] = [];
      for (let i = t; i !== Math.round(shown) - dir && wanted.length < BUDGET; i -= dir) wanted.push(i);
      for (let d = 1; d <= PAD; d++) wanted.push(t + dir * d, t - dir * d);
      for (const i of wanted) {
        if (decoding.size >= 3) break;
        if (i < 0 || i >= FRAMES || frames[i] || decoding.has(i) || !blobs[i]) continue;
        if (decodedCount + decoding.size >= BUDGET + 4) break;
        decoding.add(i);
        decode(blobs[i]!)
          .then((f) => {
            if (cancelled) return release(f);
            frames[i] = f;
            decodedCount++;
            drawnKey = ""; // a better frame may be available now
            wake();
          })
          .catch(() => {
            /* undecodable frame: neighbours are drawn instead */
          })
          .finally(() => {
            decoding.delete(i);
            pump();
          });
      }
    };

    // ---- drawing: blend the two frames either side of the playhead
    const size = () => {
      const dpr = window.devicePixelRatio || 1;
      const ref = frames.find(Boolean);
      const iw = ref ? ("naturalWidth" in ref ? ref.naturalWidth : ref.width) : variant === "tall" ? 720 : 1600;
      const ih = ref ? ("naturalHeight" in ref ? ref.naturalHeight : ref.height) : variant === "tall" ? 1280 : 900;
      // never larger than the frames themselves: extra pixels only cost fill time
      const k = Math.max(0.5, Math.min(dpr, 2, iw / canvas.clientWidth, ih / canvas.clientHeight));
      const w = Math.round(canvas.clientWidth * k);
      const h = Math.round(canvas.clientHeight * k);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        drawnKey = "";
      }
    };
    const paint = (f: Frame) => {
      const fw = "naturalWidth" in f ? f.naturalWidth : f.width;
      const fh = "naturalHeight" in f ? f.naturalHeight : f.height;
      const cw = canvas.width;
      const ch = canvas.height;
      const s = Math.max(cw / fw, ch / fh); // cover
      ctx.drawImage(f, (cw - fw * s) / 2, (ch - fh * s) / 2, fw * s, fh * s);
    };
    const nearest = (i: number) => {
      for (let d = 0; d < FRAMES; d++) {
        if (frames[i - d]) return i - d;
        if (frames[i + d]) return i + d;
      }
      return -1;
    };
    const draw = () => {
      const a = Math.floor(shown);
      const b = Math.min(FRAMES - 1, a + 1);
      const mix = Math.round((shown - a) * 20) / 20; // 5% steps: no redraw for invisible changes
      if (frames[a] && frames[b]) {
        const key = `${a}|${mix}`;
        if (key === drawnKey) return;
        drawnKey = key;
        ctx.globalAlpha = 1;
        paint(frames[a]!);
        if (mix > 0 && b !== a) {
          ctx.globalAlpha = mix;
          paint(frames[b]!);
          ctx.globalAlpha = 1;
        }
        return;
      }
      const n = nearest(Math.round(shown));
      if (n < 0) return;
      const key = `n${n}`;
      if (key === drawnKey) return;
      drawnKey = key;
      ctx.globalAlpha = 1;
      paint(frames[n]!);
    };

    // ---- smoothing loop (same feel as the reel below): shown glides toward the scroll
    const tick = (now: number) => {
      const dt = Math.min(64, now - lastTime || 16);
      lastTime = now;
      shown += (target - shown) * (1 - Math.exp(-dt / SMOOTH_MS));
      if (Math.abs(target - shown) < 0.01) shown = target;
      draw();
      pump(); // the window follows the playhead
      raf = shown === target ? 0 : requestAnimationFrame(tick);
    };
    function wake() {
      if (!raf) {
        lastTime = performance.now();
        raf = requestAnimationFrame(tick);
      }
    }

    const readScroll = () => {
      const p = Math.min(1, Math.max(0, (window.scrollY - sectionTop) / run));
      target = p * (FRAMES - 1);
      const st = stageFor(p);
      if (st !== stageNow) setStage((stageNow = st));
      const dn = p > 0.93;
      if (dn !== doneNow) setDone((doneNow = dn));
    };
    const onScroll = () => {
      readScroll();
      pump();
      wake();
    };
    const measure = () => {
      sectionTop = section.getBoundingClientRect().top + window.scrollY;
      run = Math.max(1, section.offsetHeight - window.innerHeight);
      size();
    };
    const onResize = () => {
      measure();
      onScroll();
    };

    // ---- progressive download (compressed bytes for every frame; ~7-15 MB in all)
    const order = loadOrder();
    let next = 0;
    const fetchNext = () => {
      if (cancelled || next >= order.length) return;
      const i = order[next++];
      fetch(frameUrl(dir, i))
        .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
        .then((blob) => {
          if (cancelled) return;
          blobs[i] = blob;
          fetched++;
          if (fetched % 6 === 0 || fetched === FRAMES) setLoaded(fetched);
          if (fetched === 1) size();
          pump();
        })
        .catch(() => {
          /* missing frame: its neighbours are drawn instead */
        })
        .finally(() => {
          settled++;
          reportLoad.current(settled / SPLASH_FRAMES);
          fetchNext();
        });
    };
    for (let k = 0; k < 6; k++) fetchNext();

    measure();
    readScroll();
    shown = target;
    window.addEventListener("scroll", onScroll, { passive: true });
    const unwatch = watchLayout([canvas], onResize);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      unwatch();
      frames.forEach((f) => f && release(f));
    };
  }, [animated, variant]);

  const skip = () => {
    const s = sectionRef.current;
    if (!s) return;
    window.scrollTo({ top: s.offsetTop + s.offsetHeight - window.innerHeight * 0.15, behavior: "smooth" });
  };

  const intro = stage === 0;

  return (
    <section
      ref={sectionRef}
      className="scroll-hero"
      data-animated={animated ? "" : undefined}
      aria-label="Introduction"
    >
      <div className="scroll-hero__pin">
        {/* Still for no-JS and reduced motion; the canvas covers it once frames load */}
        <picture className="scroll-hero__still">
          <source media={TALL_QUERY} srcSet={SETS.tall.poster} />
          <img src={SETS.wide.poster} alt="" />
        </picture>
        <canvas ref={canvasRef} className="scroll-hero__canvas" aria-hidden="true" />
        {/* Heavy behind the intro copy; eases off once the story starts so the city reads */}
        <div className="scroll-hero__scrim" aria-hidden="true" data-soft={animated && !intro ? "" : undefined} />

        <div className="container scroll-hero__intro" data-hidden={animated && !intro ? "" : undefined}>
          <p className="eyebrow">
            {site.name} / {site.shortName}
          </p>
          <h1>Software that feels inevitable.</h1>
          <p className="lead">
            We turn ideas into premium digital systems: clean websites, capable platforms, design identities, and
            product operations.
          </p>
          <div className="actions">
            <ContactButton className="button scroll-hero__button">Start a project</ContactButton>
            <Link href="/about/">About Senevon</Link>
          </div>
        </div>

        {animated && (
          <>
            <ol className="container scroll-hero__stages" aria-hidden="true">
              {STAGES.map((s, i) => (
                <li key={s.n} data-active={i === stage && i > 0 ? "" : undefined}>
                  <span className="mono">
                    {s.n} / {s.name}
                  </span>
                  <span className="scroll-hero__line">{s.line}</span>
                </li>
              ))}
            </ol>

            <div className="container scroll-hero__outro" data-shown={done ? "" : undefined}>
              <ContactButton className="button scroll-hero__button">Start a project</ContactButton>
            </div>

            <div className="scroll-hero__rail" aria-hidden="true">
              {STAGES.map((s, i) => (
                <span key={s.n} data-on={i <= stage ? "" : undefined} />
              ))}
            </div>

            {intro && (
              <p className="scroll-hero__hint mono" aria-hidden="true">
                Scroll
              </p>
            )}
            {!done && (
              <button type="button" className="scroll-hero__skip mono" onClick={skip}>
                Skip intro
              </button>
            )}
            {loaded < FRAMES && loaded > 0 && (
              <span className="scroll-hero__loading mono" aria-hidden="true">
                {Math.round((loaded / FRAMES) * 100)}%
              </span>
            )}
          </>
        )}
      </div>
    </section>
  );
}
