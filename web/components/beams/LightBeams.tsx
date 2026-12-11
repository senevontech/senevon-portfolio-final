"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";
import { watchLayout } from "@/lib/watchLayout";
import "./light-beams.css";

/*
 * Light beams: a full screen of black that pins, and scrolling raises seven orange light
 * beams from a glossy floor (scrubbed, so scrolling back lowers them). The beams are a film
 * rendered in Blender (Cycles: glowing glass columns, a thin haze, a mirror floor, bloom),
 * played by the scroll position on a canvas, like the hero.
 * Depth: one beam in front, then pairs further back (five beams on wide screens, three on
 * phones); the front one rises first, then each level behind it.
 * On the next scroll, people appear: the silhouette artwork (public/beams/people), placed by
 * the page over the film where each would stand in the rendered room (positions and sizes
 * projected from the Blender camera), with a reflection in the glossy floor, fading in from
 * the front back. Being page elements, they are sharp at any size and can be swapped freely.
 *
 * Smoothness (as the hero): the playhead glides toward the scroll position (frame-rate
 * independent), the two frames either side of it are blended so motion never steps, frames
 * are decoded off the main thread (ImageBitmap) in a window around the playhead, the canvas
 * is never larger than the frames, and scrolling never reads layout; the people only change
 * opacity. Frames only start to download as the section approaches.
 * Reduced motion, short screens and no JavaScript: the finished picture as a still.
 */

const FRAMES = 61;
// Bump when the frames are re-rendered: same file names, so browsers must not reuse old ones
const FILM = "beams-6";
const FRAME_SIZE = { wide: [1600, 900], tall: [720, 1280] } as const;
const SETS = {
  wide: { dir: "/beams/desktop", poster: `/beams/poster-desktop.jpg?v=${FILM}` },
  tall: { dir: "/beams/mobile", poster: `/beams/poster-mobile.jpg?v=${FILM}` }
} as const;
const TALL_QUERY = "(max-aspect-ratio: 4/5)";

// Timeline in screen-heights of scroll (svh): the beams rise over 0-100 (the film), the
// people fade in over 104-126, then everything holds until the pin releases
const RUN_SVH = 150;
const FILM_SVH = 100;
const PERSON_FADE = 14;
const SMOOTH_MS = 90; // same feel as the sections above

// The silhouettes (the supplied artwork, cropped and made solid black)
const ART = {
  suit: "/beams/people/suit.webp",
  casual1: "/beams/people/casual-1.webp",
  casual2: "/beams/people/casual-2.webp"
} as const;

/* Where each person stands, as fractions of the film frame (projected from the Blender
   camera): x = centre, foot = feet (from the top), h = height. One person in front of each
   beam: five on wide screens (16:9 film), three on phones (9:16 film). Listed front to back,
   which is also the order they appear in. */
type Person = { art: keyof typeof ART; flip: boolean; x: number; foot: number; h: number; start: number };
const PEOPLE: Record<"wide" | "tall", Person[]> = {
  wide: [
    { art: "casual1", flip: false, x: 0.5, foot: 0.88466, h: 0.29889, start: 104 },
    { art: "suit", flip: true, x: 0.2, foot: 0.86304, h: 0.21953, start: 106 },
    { art: "suit", flip: false, x: 0.8, foot: 0.86304, h: 0.22835, start: 108 },
    { art: "casual2", flip: true, x: 0.35, foot: 0.83951, h: 0.1367, start: 110 },
    { art: "casual2", flip: false, x: 0.65, foot: 0.83951, h: 0.14183, start: 112 }
  ],
  tall: [
    { art: "casual1", flip: false, x: 0.5, foot: 0.77795, h: 0.13398, start: 104 },
    { art: "suit", flip: true, x: 0.24815, foot: 0.76826, h: 0.0984, start: 106 },
    { art: "suit", flip: false, x: 0.75185, foot: 0.76826, h: 0.10236, start: 108 }
  ]
};

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const frameUrl = (dir: string, i: number) => `${dir}/${String(i + 1).padStart(3, "0")}.webp?v=${FILM}`;

/** The film frame's box on screen: cover, the floor line kept near the bottom (the canvas
    paint and the still's object-position use the same rule). */
function frameBox(cw: number, ch: number, fw: number, fh: number) {
  const s = Math.max(cw / fw, ch / fh);
  const w = fw * s;
  const h = fh * s;
  return { left: (cw - w) / 2, top: (ch - h) * 0.7, width: w, height: h };
}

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
  const pinRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const peopleRef = useRef<HTMLDivElement>(null);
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

  // The people layer covers exactly the film frame's box, in both modes
  useEffect(() => {
    const pin = pinRef.current;
    const people = peopleRef.current;
    if (!pin || !people) return;
    const [fw, fh] = FRAME_SIZE[variant];
    const place = () => {
      const b = frameBox(pin.clientWidth, pin.clientHeight, fw, fh);
      people.style.left = `${b.left}px`;
      people.style.top = `${b.top}px`;
      people.style.width = `${b.width}px`;
      people.style.height = `${b.height}px`;
    };
    place();
    return watchLayout([pin], place);
  }, [variant]);

  useEffect(() => {
    if (!pinned) return;
    const section = sectionRef.current;
    const canvas = canvasRef.current;
    const peopleLayer = peopleRef.current;
    if (!section || !canvas || !peopleLayer) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;
    const persons = [...peopleLayer.querySelectorAll<HTMLElement>(".beams__person")];

    const { dir } = SETS[variant];
    const [FW, FH] = FRAME_SIZE[variant];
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
    let uTarget = 0; // scroll position in svh steps
    let uShown = 0; // gliding toward uTarget
    const frameAt = (u: number) => (Math.min(u, FILM_SVH) / FILM_SVH) * (FRAMES - 1);
    let target = 0; // frame positions (float) for the decoder and the drawing
    let shown = 0;
    let drawnKey = "";
    const personKey: string[] = persons.map(() => "");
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
      const k = Math.max(0.5, Math.min(dpr, 2, FW / canvas.clientWidth, FH / canvas.clientHeight));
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
      const b = frameBox(canvas.width, canvas.height, fw, fh);
      ctx.drawImage(f, b.left, b.top, b.width, b.height);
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
    // the people fade in, front to back
    const drawPeople = () => {
      for (let i = 0; i < persons.length; i++) {
        const e = easeInOut(clamp01((uShown - PEOPLE[variant][i].start) / PERSON_FADE));
        const key = e.toFixed(3);
        if (key === personKey[i]) continue;
        personKey[i] = key;
        persons[i].style.opacity = key;
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(64, now - lastTime || 16);
      lastTime = now;
      uShown += (uTarget - uShown) * (1 - Math.exp(-dt / SMOOTH_MS));
      if (Math.abs(uTarget - uShown) < 0.02) uShown = uTarget;
      shown = frameAt(uShown);
      draw();
      drawPeople();
      pump();
      raf = uShown === uTarget ? 0 : requestAnimationFrame(tick);
    };
    function wake() {
      if (!raf) {
        lastTime = performance.now();
        raf = requestAnimationFrame(tick);
      }
    }

    const readScroll = () => {
      const p = clamp01((window.scrollY - sectionTop) / run);
      uTarget = p * RUN_SVH;
      target = frameAt(uTarget);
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
    uShown = uTarget;
    shown = target;
    drawPeople();
    window.addEventListener("scroll", onScroll, { passive: true });
    const unwatch = watchLayout([canvas], onResize);
    return () => {
      cancelled = true;
      near.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      unwatch();
      frames.forEach((f) => f && release(f));
      persons.forEach((p) => (p.style.opacity = ""));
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
      <div ref={pinRef} className="beams__pin">
        {pinned ? (
          <canvas ref={canvasRef} className="beams__canvas" />
        ) : (
          <picture>
            <source media={TALL_QUERY} srcSet={SETS.tall.poster} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="beams__still" src={SETS.wide.poster} alt="" loading="lazy" decoding="async" />
          </picture>
        )}
        <div ref={peopleRef} className="beams__people">
          {PEOPLE[variant].map((p, i) => {
            const { foot, h } = p;
            return (
              <div
                key={i}
                className="beams__person"
                data-flip={p.flip ? "" : undefined}
                style={{ left: `${p.x * 100}%`, top: `${foot * 100}%`, ["--h" as string]: h } as CSSProperties}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="beams__figure" src={ART[p.art]} alt="" decoding="async" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="beams__reflection" src={ART[p.art]} alt="" decoding="async" />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
