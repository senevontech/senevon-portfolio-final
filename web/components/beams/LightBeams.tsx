"use client";

import { useEffect, useRef, useState } from "react";
import { watchLayout } from "@/lib/watchLayout";
import "./light-beams.css";

/*
 * Light beams: a full screen of black that pins, and scrolling raises seven orange light
 * beams from a glossy floor (scrubbed, so scrolling back lowers them). The picture is a film
 * rendered in Blender (Cycles: glowing glass columns, a thin haze, a mirror floor, bloom),
 * played by the scroll position on a canvas, like the hero.
 * Depth: one beam in front, then two, two and two further back; the front one rises first,
 * then each level behind it. On the next scroll, people appear: dark silhouettes standing
 * before the light (some against the beams, some against the glow they cast on the far
 * wall), mirrored in the floor.
 *
 * Smoothness (as the hero): the playhead glides toward the scroll position (frame-rate
 * independent), the two frames either side of it are blended so motion never steps, frames
 * are decoded off the main thread (ImageBitmap) in a window around the playhead, the canvas
 * is never larger than the frames, and scrolling never reads layout. Frames only start to
 * download as the section approaches, so they never compete with the hero's.
 * Reduced motion, short screens and no JavaScript: the finished picture as a still.
 */

const FRAMES = 85; // 1-61: the beams rise; 62-85: the people appear
// Bump when the frames are re-rendered: same file names, so browsers must not reuse old ones
const FILM = "beams-4";
const SETS = {
  wide: { dir: "/beams/desktop", poster: `/beams/poster-desktop.jpg?v=${FILM}` },
  tall: { dir: "/beams/mobile", poster: `/beams/poster-mobile.jpg?v=${FILM}` }
} as const;
const TALL_QUERY = "(max-aspect-ratio: 4/5)";

// Timeline in screen-heights of scroll (svh): the film plays over the first FILM_SVH (the
// beams rise over 0-100, the people fade in over 100-140), then the picture holds until the
// pin releases
const RUN_SVH = 165;
const FILM_SVH = 140;
const SMOOTH_MS = 90; // same feel as the sections above

const frameUrl = (dir: string, i: number) => `${dir}/${String(i + 1).padStart(3, "0")}.webp?v=${FILM}`;

/** Load order: first and last, then halving strides so coverage grows evenly. */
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
  push(FRAMES - 1);
  for (let step = 16; step >= 1; step /= 2) for (let i = 0; i < FRAMES; i += step) push(i);
  return order;
}

export function LightBeams() {
  const sectionRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [variant, setVariant] = useState<keyof typeof SETS>("wide");
  const [pinned, setPinned] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: no-preference) and (min-height: 540px)");
    const tall = window.matchMedia(TALL_QUERY);
    const sync = () => {
      setPinned(mq.matches);
      setVariant(tall.matches ? "tall" : "wide");
    };
    sync();
    mq.addEventListener("change", sync);
    tall.addEventListener("change", sync);
    return () => {
      mq.removeEventListener("change", sync);
      tall.removeEventListener("change", sync);
    };
  }, []);

  useEffect(() => {
    if (!pinned) return;
    const section = sectionRef.current;
    const canvas = canvasRef.current;
    if (!section || !canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    const { dir } = SETS[variant];
    const nav = navigator as Navigator & { deviceMemory?: number };
    const BUDGET = (nav.deviceMemory ?? 8) <= 4 ? 12 : 22; // decoded frames kept at once
    const PAD = Math.floor(BUDGET / 2) - 1;
    const canBitmap = typeof createImageBitmap === "function";

    type Frame = ImageBitmap | HTMLImageElement;
    const blobs: (Blob | null)[] = new Array(FRAMES).fill(null);
    const frames: (Frame | null)[] = new Array(FRAMES).fill(null);
    const decoding = new Set<number>();
    let decodedCount = 0;
    let cancelled = false;

    let sectionTop = 0;
    let run = 1;
    let target = 0; // frame position wanted by the scroll (float)
    let shown = 0; // frame position on screen, gliding toward target
    let drawnKey = "";
    let raf = 0;
    let lastTime = 0;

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
    const distance = (i: number) => {
      const lo = Math.min(shown, target);
      const hi = Math.max(shown, target);
      return i < lo ? lo - i : i > hi ? i - hi : 0;
    };
    const pump = () => {
      if (cancelled) return;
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
      const t = Math.round(target);
      const step = target >= shown ? 1 : -1;
      const wanted: number[] = [];
      for (let i = t; i !== Math.round(shown) - step && wanted.length < BUDGET; i -= step) wanted.push(i);
      for (let d = 1; d <= PAD; d++) wanted.push(t + step * d, t - step * d);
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
            drawnKey = "";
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
      const iw = variant === "tall" ? 720 : 1600;
      const ih = variant === "tall" ? 1280 : 900;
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
      const s = Math.max(cw / fw, ch / fh); // cover; the floor line stays near the bottom
      ctx.drawImage(f, (cw - fw * s) / 2, (ch - fh * s) * 0.7, fw * s, fh * s);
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

    const tick = (now: number) => {
      const dt = Math.min(64, now - lastTime || 16);
      lastTime = now;
      shown += (target - shown) * (1 - Math.exp(-dt / SMOOTH_MS));
      if (Math.abs(target - shown) < 0.01) shown = target;
      draw();
      pump();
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
      target = Math.min(1, (p * RUN_SVH) / FILM_SVH) * (FRAMES - 1);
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
      drawnKey = "";
      onScroll();
    };

    // ---- download (a few MB in all), started as the section approaches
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
          pump();
        })
        .catch(() => {
          /* missing frame: its neighbours are drawn instead */
        })
        .finally(fetchNext);
    };
    const near = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          near.disconnect();
          for (let k = 0; k < 6; k++) fetchNext();
        }
      },
      { rootMargin: "200% 0px" }
    );
    near.observe(section);

    measure();
    readScroll();
    shown = target;
    window.addEventListener("scroll", onScroll, { passive: true });
    const unwatch = watchLayout([canvas], onResize);
    return () => {
      cancelled = true;
      near.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      unwatch();
      frames.forEach((f) => f && release(f));
    };
  }, [pinned, variant]);

  return (
    <div
      ref={sectionRef}
      className="beams"
      data-pinned={pinned ? "" : undefined}
      style={{ ["--beams-run" as string]: `${RUN_SVH}svh` }}
      aria-hidden="true"
    >
      <div className="beams__pin">
        {pinned ? (
          <canvas ref={canvasRef} className="beams__canvas" />
        ) : (
          <picture>
            <source media={TALL_QUERY} srcSet={SETS.tall.poster} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="beams__still" src={SETS.wide.poster} alt="" loading="lazy" decoding="async" />
          </picture>
        )}
      </div>
    </div>
  );
}
