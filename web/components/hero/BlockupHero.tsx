"use client";

import Link from "next/link";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { BASE, startBlockup } from "@/components/blockup/engine";
import { ContactButton } from "@/components/SiteModals";
import { site } from "@/lib/content";
import { onSmoothScroll, scrollToY } from "@/lib/smoothScroll";
import { watchLayout } from "@/lib/watchLayout";
import "./blockup-hero.css";

/*
 * Scroll-story hero, real-time 3D. The section is several screens tall; its inner frame stays
 * pinned while the scroll position drives the blockup scene (components/blockup/engine.ts,
 * rendered live with three.js from the Blender scene): scattered fragments wake, fly in and
 * assemble block by block into a basalt cube with a glowing orange S cut into every face.
 *   0 intro copy   1 spark: fragments light up and lift   2 signal: the block and its S rise
 *   3 material: the block completes   4 presence: an energy wave climbs it, final call to action
 * Until the scene is ready a Blender still of its first frame shows; without JavaScript, with
 * reduced motion or without WebGL, a still of the finished block.
 */

// Rendered in Blender (blockup/scripts/render_poster.py). "start" matches the live scene's first
// frame, so the swap to it is seamless; "final" (the finished block) is the still for no JS,
// reduced motion, or no WebGL. Bump POSTER_V when re-rendering: same file names.
const POSTER_V = "blockup-4";
const poster = (name: "start" | "final", kind: "desktop" | "mobile") => `${BASE}/poster-${name}-${kind}.jpg?v=${POSTER_V}`;
const TALL_QUERY = "(max-aspect-ratio: 4/5)";
// Stage boundaries as scroll progress, matched to the assembly (scene frames 46-232 of 300)
const STAGE_AT = [0, 0.2, 0.5, 0.8, 1];
const FINAL_FROM = 0.88; // the energy wave has climbed the block: outro shows
// The intro copy scales down and fades over the first part of the scroll, then the story's
// captions take over
const INTRO_END = 0.1;
const TITLE = "Software that feels inevitable.";

const STAGES = [
  { n: "01", name: "Blueprint", line: "Every system starts as structure." },
  { n: "02", name: "Spark", line: "One idea, ignited at the base." },
  { n: "03", name: "Signal", line: "It runs through everything." },
  { n: "04", name: "Material", line: "Then it becomes real." },
  { n: "05", name: "Presence", line: "And impossible to miss." }
];

/** Stage s plays while progress runs from STAGE_AT[s - 1] to STAGE_AT[s]; 0 is the intro. */
function stageFor(p: number) {
  if (p < INTRO_END) return 0;
  for (let s = 1; s < STAGE_AT.length; s++) if (p <= STAGE_AT[s]) return s;
  return STAGE_AT.length - 1;
}

export function BlockupHero() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [animated, setAnimated] = useState(false); // false until JS confirms motion is OK
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [loaded, setLoaded] = useState(0);
  const [progress, setProgress] = useState(0);
  // "play" once the splash curtain lifts: the title arrives and the 3D scene starts
  const [intro, setIntro] = useState<"wait" | "play" | null>(null);
  const curtainUp = intro === "play";

  // Phones and tablets (touch only, no hover) get the still: the live scene is an 11 MB download,
  // holds the main thread for seconds while it sets up and is heavy to draw on every scroll.
  // So do people who ask for reduced motion.
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const touch = window.matchMedia("(hover: none) and (pointer: coarse)");
    const sync = () => setAnimated(!motion.matches && !touch.matches);
    sync();
    motion.addEventListener("change", sync);
    touch.addEventListener("change", sync);
    return () => {
      motion.removeEventListener("change", sync);
      touch.removeEventListener("change", sync);
    };
  }, []);

  // The 3D scene starts once the curtain lifts: setting it up (models, shaders) holds the main
  // thread for a moment, which would otherwise keep the curtain down after the page has loaded.
  // Meanwhile its matching still (the poster) shows, and the scene fades in over it when ready.
  useEffect(() => {
    if (!animated || !curtainUp) return;
    const section = sectionRef.current;
    const canvas = canvasRef.current;
    if (!section || !canvas) return;
    setStatus("loading");
    return startBlockup({
      section,
      canvas,
      trackId: null, // the splash doesn't wait for the scene
      onStatus: setStatus,
      onLoad: setLoaded,
      onProgress: setProgress
    });
  }, [animated, curtainUp]);

  // the intro copy shrinks toward the left edge with the scroll (written as --k, 0..1,
  // straight from the smoothed scroll: no re-render per frame)
  const copyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const section = sectionRef.current;
    const copy = copyRef.current;
    if (!animated || !section || !copy) return;
    let top = 0;
    let run = 1;
    let last = "";
    const measure = () => {
      top = section.getBoundingClientRect().top + window.scrollY;
      run = Math.max(1, section.offsetHeight - window.innerHeight);
    };
    const update = (y: number) => {
      const k = Math.min(1, Math.max(0, (y - top) / run / INTRO_END));
      const key = k.toFixed(4);
      if (key !== last) copy.style.setProperty("--k", (last = key));
    };
    measure();
    update(window.scrollY);
    const off = onSmoothScroll(update);
    const unwatch = watchLayout([section], () => {
      measure();
      update(window.scrollY);
    });
    return () => {
      off();
      unwatch();
      copy.style.removeProperty("--k");
    };
  }, [animated]);

  // the title's arrival: held while the splash curtain is down, played as it lifts
  // (without JavaScript the copy simply shows)
  useEffect(() => {
    const html = document.documentElement;
    setIntro("wait");
    let raf = 0;
    const check = () => {
      if (html.hasAttribute("data-splash")) return;
      raf = requestAnimationFrame(() => setIntro("play"));
      mo.disconnect();
    };
    const mo = new MutationObserver(check);
    mo.observe(html, { attributes: true, attributeFilter: ["data-splash"] });
    // the curtain sets its attribute right after mounting: look once it has had the chance
    const t = setTimeout(check, 60);
    return () => {
      mo.disconnect();
      clearTimeout(t);
      cancelAnimationFrame(raf);
    };
  }, []);

  const p = progress / 100;
  const live = animated && status === "ready";
  const stage = live ? stageFor(p) : 0;
  const done = live && p >= FINAL_FROM;
  const atIntro = stage === 0;
  // the scene failed (no WebGL, assets missing): behave like reduced motion, one still screen
  const scrolly = animated && status !== "error";

  const skip = () => {
    const s = sectionRef.current;
    if (!s) return;
    scrollToY(s.offsetTop + s.offsetHeight - window.innerHeight * 0.15);
  };

  return (
    <section
      ref={sectionRef}
      className="scroll-hero blockup-hero"
      data-theme="dark"
      data-animated={scrolly ? "" : undefined}
      data-ready={live ? "" : undefined}
      data-intro={intro ?? undefined}
      aria-label="Introduction"
    >
      <div className="scroll-hero__pin">
        {/* Still for no-JS, reduced motion and while the scene loads; the canvas fades in over it */}
        <picture className="scroll-hero__still">
          <source media={TALL_QUERY} srcSet={poster(scrolly ? "start" : "final", "mobile")} />
          <img src={poster(scrolly ? "start" : "final", "desktop")} alt="" />
        </picture>
        {scrolly && <canvas ref={canvasRef} className="scroll-hero__canvas" aria-hidden="true" />}
        {/* Heavy behind the intro copy; eases off once the story starts so the block reads */}
        <div className="scroll-hero__scrim" aria-hidden="true" data-soft={live && !atIntro ? "" : undefined} />

        <div className="container scroll-hero__intro" data-hidden={live && !atIntro ? "" : undefined}>
          {/* scales down toward the left edge as the scroll begins (--k) */}
          <div ref={copyRef} className="scroll-hero__copy">
            <p className="eyebrow scroll-hero__in" style={{ "--d": "0ms" } as CSSProperties}>
              {site.name} / {site.shortName}
            </p>
            {/* oversized, at half opacity; the words fade in one after another once the curtain lifts */}
            <h1 className="scroll-hero__title">
              {TITLE.split(" ").map((w, i, all) => (
                <span key={i}>
                  <span className="scroll-hero__word" style={{ "--i": i } as CSSProperties}>
                    {w}
                  </span>
                  {i < all.length - 1 ? " " : ""}
                </span>
              ))}
            </h1>
            <p className="lead scroll-hero__in" style={{ "--d": "520ms" } as CSSProperties}>
              We turn ideas into premium digital systems: clean websites, capable platforms, design identities, and
              product operations.
            </p>
            <div className="actions scroll-hero__in" style={{ "--d": "680ms" } as CSSProperties}>
              <ContactButton className="button scroll-hero__button">Start a project</ContactButton>
              <Link href="/about/">About Senevon</Link>
            </div>
          </div>
        </div>

        {scrolly && (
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

            {atIntro && (
              <p className="scroll-hero__hint mono" aria-hidden="true">
                Scroll
              </p>
            )}
            {!done && (
              <button type="button" className="scroll-hero__skip mono" onClick={skip}>
                Skip intro
              </button>
            )}
            {status === "loading" && (
              <span className="scroll-hero__loading mono" aria-hidden="true">
                {loaded}%
              </span>
            )}
          </>
        )}
      </div>
    </section>
  );
}
