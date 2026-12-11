"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BASE, startBlockup } from "@/components/blockup/engine";
import { ContactButton } from "@/components/SiteModals";
import { site } from "@/lib/content";
import { scrollToY } from "@/lib/smoothScroll";
import "./scroll-hero.css";
import "./blockup-hero.css";

/*
 * Scroll-story hero, real-time 3D. The section is several screens tall; its inner frame stays
 * pinned while the scroll position drives the blockup scene (components/blockup/engine.ts,
 * rendered live with three.js from the Blender scene): scattered fragments wake, fly in and
 * assemble block by block into a basalt cube with a glowing orange S cut into every face.
 *   0 intro copy   1 spark: fragments light up and lift   2 signal: the block and its S rise
 *   3 material: the block completes   4 presence: an energy wave climbs it, final call to action
 * Until the scene is ready (and without JavaScript, or with reduced motion) a still of the
 * finished block rendered in Blender shows instead.
 */

const POSTER = {
  wide: `${BASE}/poster-desktop.jpg`,
  tall: `${BASE}/poster-mobile.jpg`
};
const TALL_QUERY = "(max-aspect-ratio: 4/5)";
// Stage boundaries as scroll progress, matched to the assembly (scene frames 46-232 of 300)
const STAGE_AT = [0, 0.2, 0.5, 0.8, 1];
const FINAL_FROM = 0.88; // the energy wave has climbed the block: outro shows

const STAGES = [
  { n: "01", name: "Blueprint", line: "Every system starts as structure." },
  { n: "02", name: "Spark", line: "One idea, ignited at the base." },
  { n: "03", name: "Signal", line: "It runs through everything." },
  { n: "04", name: "Material", line: "Then it becomes real." },
  { n: "05", name: "Presence", line: "And impossible to miss." }
];

/** Stage s plays while progress runs from STAGE_AT[s - 1] to STAGE_AT[s]; 0 is the intro. */
function stageFor(p: number) {
  if (p < 0.02) return 0;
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

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setAnimated(!motion.matches);
    sync();
    motion.addEventListener("change", sync);
    return () => motion.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!animated) return;
    const section = sectionRef.current;
    const canvas = canvasRef.current;
    if (!section || !canvas) return;
    setStatus("loading");
    return startBlockup({
      section,
      canvas,
      trackId: "hero-blockup",
      onStatus: setStatus,
      onLoad: setLoaded,
      onProgress: setProgress
    });
  }, [animated]);

  const p = progress / 100;
  const live = animated && status === "ready";
  const stage = live ? stageFor(p) : 0;
  const done = live && p >= FINAL_FROM;
  const intro = stage === 0;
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
      data-animated={scrolly ? "" : undefined}
      data-ready={live ? "" : undefined}
      aria-label="Introduction"
    >
      <div className="scroll-hero__pin">
        {/* Still for no-JS, reduced motion and while the scene loads; the canvas fades in over it */}
        <picture className="scroll-hero__still">
          <source media={TALL_QUERY} srcSet={POSTER.tall} />
          <img src={POSTER.wide} alt="" />
        </picture>
        {scrolly && <canvas ref={canvasRef} className="scroll-hero__canvas" aria-hidden="true" />}
        {/* Heavy behind the intro copy; eases off once the story starts so the block reads */}
        <div className="scroll-hero__scrim" aria-hidden="true" data-soft={live && !intro ? "" : undefined} />

        <div className="container scroll-hero__intro" data-hidden={live && !intro ? "" : undefined}>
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
