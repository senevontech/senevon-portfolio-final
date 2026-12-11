"use client";

import { useEffect, useRef, useState } from "react";
import { startBlockup } from "./engine";
import "./blockup.css";

/*
 * /3dtest: the blockup scene (components/blockup/engine.ts) on its own, with a progress HUD.
 * The home hero (components/hero/BlockupHero.tsx) runs the same engine.
 */

const STAGES = [
  { at: 0, name: "Dormant", line: "Fragments lie scattered across the floor." },
  { at: 0.12, name: "Wake", line: "They light up and leave the ground." },
  { at: 0.3, name: "Assemble", line: "Block by block, layer by layer." },
  { at: 0.8, name: "Complete", line: "One structure, charged from within." }
];

export function BlockupScene() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [loadPct, setLoadPct] = useState(0);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const section = sectionRef.current;
    const canvas = canvasRef.current;
    if (!section || !canvas) return;
    return startBlockup({
      section,
      canvas,
      onStatus: setStatus,
      onLoad: setLoadPct,
      onProgress: setProgress
    });
  }, []);

  let stage = 0;
  STAGES.forEach((s, i) => {
    if (progress / 100 >= s.at) stage = i;
  });

  return (
    <section ref={sectionRef} className="blockup" data-animated="" aria-label="Blockup, real-time 3D scene">
      <div className="blockup__pin">
        <canvas ref={canvasRef} className="blockup__canvas" aria-hidden="true" />
        <div className="blockup__scrim" aria-hidden="true" />
        {status === "ready" && (
          <>
            <div className="container blockup__caption">
              <p className="mono">
                {String(stage + 1).padStart(2, "0")} / {STAGES[stage].name}
              </p>
              <p className="blockup__line">{STAGES[stage].line}</p>
            </div>
            <div className="blockup__hud mono" aria-hidden="true">
              <span>real-time · three.js</span>
              <span>{progress}%</span>
            </div>
            <div className="blockup__bar" aria-hidden="true">
              <span style={{ transform: `scaleX(${progress / 100})` }} />
            </div>
          </>
        )}
        {status === "loading" && <p className="container blockup__status mono">Loading scene {loadPct}%</p>}
        {status === "error" && (
          <p className="container blockup__status mono">
            The 3D scene could not start (WebGL unavailable or assets missing).
          </p>
        )}
      </div>
    </section>
  );
}
