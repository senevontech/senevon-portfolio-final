"use client";

import { useEffect, useRef, useState } from "react";
import { trackLoad } from "@/lib/loading";
import { watchLayout } from "@/lib/watchLayout";
import "./blockup.css";

/*
 * The blockup scene, rendered live with three.js. A corrupted block of basalt and red crystal
 * is assembled chunk by chunk by a swarm of cube-bots; scrolling drives the timeline.
 *
 * Source: the Blender scene in E:\s15\3Ds\models\snv\blockup, exported by
 * scripts/export_web3d.py into /public/3dtest/blockup3d:
 *   blockup.glb    chunks, bots, debris, core (Draco) + baked transform animation
 *   timeline.bin   per frame: camera position + target, then every object's glow (uint8)
 *   scene.json     frame count, fps, glow object order
 *   tex/, env.hdr  PBR maps, baked crack / facet / ember maps, studio HDRI
 * Materials, lights, fog and bloom are rebuilt here: Blender's node trees don't survive glTF.
 * Frames are drawn on demand (scroll, pointer parallax), not in a constant loop.
 */

const BASE = "/3dtest/blockup3d";
const DRACO = "/3dtest/draco/";
const SMOOTH_MS = 140; // playhead easing on top of the page's smooth scroll
const PARALLAX = 0.45; // metres the camera drifts with the pointer

type SceneMeta = {
  frames: number;
  fps: number;
  glowMax: number;
  glowObjects: string[];
  lensMm: number;
  sensorMm: number;
};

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
  const [fps, setFps] = useState(0);

  useEffect(() => {
    const section = sectionRef.current;
    const canvas = canvasRef.current;
    if (!section || !canvas) return;
    const report = trackLoad("blockup-3d", 3);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      const THREE = await import("three");
      const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
      const { DRACOLoader } = await import("three/addons/loaders/DRACOLoader.js");
      const { HDRLoader } = await import("three/addons/loaders/HDRLoader.js");
      const { EffectComposer } = await import("three/addons/postprocessing/EffectComposer.js");
      const { RenderPass } = await import("three/addons/postprocessing/RenderPass.js");
      const { UnrealBloomPass } = await import("three/addons/postprocessing/UnrealBloomPass.js");
      const { OutputPass } = await import("three/addons/postprocessing/OutputPass.js");
      if (disposed) return;

      // ---------------------------------------------------------------- renderer
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
      } catch {
        setStatus("error");
        report(1);
        return;
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      renderer.toneMapping = THREE.AgXToneMapping;
      renderer.toneMappingExposure = 1.0;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;

      const scene = new THREE.Scene();
      const HORIZON = new THREE.Color(0.011, 0.012, 0.015);
      const ZENITH = new THREE.Color(0.0025, 0.0028, 0.0035);
      scene.fog = new THREE.Fog(HORIZON, 18, 44);
      scene.background = ZENITH;

      // sky dome: graded backdrop, horizon colour = fog colour so the floor melts into it
      {
        const g = new THREE.SphereGeometry(95, 32, 16);
        const pos = g.attributes.position;
        const col = new Float32Array(pos.count * 3);
        const c = new THREE.Color();
        for (let i = 0; i < pos.count; i++) {
          const y = pos.getY(i) / 95;
          c.copy(HORIZON).lerp(ZENITH, Math.min(1, Math.max(0, y / 0.6)));
          c.toArray(col, i * 3);
        }
        g.setAttribute("color", new THREE.BufferAttribute(col, 3));
        const sky = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false }));
        scene.add(sky);
      }

      // ---------------------------------------------------------------- loading
      const manager = new THREE.LoadingManager();
      let parts = 0;
      const partsTotal = 15;
      const bump = () => {
        parts++;
        const p = Math.min(1, parts / partsTotal);
        report(p);
        setLoadPct(Math.round(p * 100));
      };
      const texLoader = new THREE.TextureLoader(manager);
      const tex = (name: string, srgb: boolean, repeat: number) =>
        new Promise<InstanceType<typeof THREE.Texture>>((resolve, reject) =>
          texLoader.load(
            `${BASE}/tex/${name}`,
            (t) => {
              t.wrapS = t.wrapT = THREE.RepeatWrapping;
              t.repeat.set(repeat, repeat);
              t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
              t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
              bump();
              resolve(t);
            },
            undefined,
            reject
          )
        );
      const draco = new DRACOLoader(manager).setDecoderPath(DRACO);
      const gltfLoader = new GLTFLoader(manager).setDRACOLoader(draco);

      let meta: SceneMeta;
      let timeline: ArrayBuffer;
      let gltf: Awaited<ReturnType<typeof gltfLoader.loadAsync>>;
      let env: InstanceType<typeof THREE.DataTexture>;
      const T: Record<string, InstanceType<typeof THREE.Texture>> = {};
      try {
        const texList: [string, string, boolean, number][] = [
          ["rockA_map", "rockA_diffuse.jpg", true, 2.4],
          ["rockA_nor", "rockA_nor.jpg", false, 2.4],
          ["rockA_rough", "rockA_rough.jpg", false, 2.4],
          ["rockB_map", "rockB_diffuse.jpg", true, 2.0],
          ["rockB_nor", "rockB_nor.jpg", false, 2.0],
          ["rockB_rough", "rockB_rough.jpg", false, 2.0],
          ["floor_map", "floor_diffuse.jpg", true, 33],
          ["floor_nor", "floor_nor.jpg", false, 33],
          ["cracks", "cracks.png", false, 0.9],
          ["facets", "facets.png", false, 2.2],
          ["embers", "embers.png", false, 1]
        ];
        const [m, tl, g, e] = await Promise.all([
          fetch(`${BASE}/scene.json`).then((r) => (r.ok ? r.json() : Promise.reject(r.status))),
          fetch(`${BASE}/timeline.bin`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))),
          gltfLoader.loadAsync(`${BASE}/blockup.glb`).then((x) => (bump(), x)),
          new HDRLoader(manager).loadAsync(`${BASE}/env.hdr`).then((x) => (bump(), x)),
          ...texList.map(([k, f, s, r]) => tex(f, s, r).then((t) => (T[k] = t)))
        ]);
        meta = m;
        timeline = tl;
        gltf = g;
        env = e;
        bump();
        bump();
      } catch {
        if (!disposed) setStatus("error");
        report(1);
        renderer.dispose();
        return;
      }
      if (disposed) {
        renderer.dispose();
        return;
      }

      // ---------------------------------------------------------------- lighting
      const pmrem = new THREE.PMREMGenerator(renderer);
      env.mapping = THREE.EquirectangularReflectionMapping;
      const envRT = pmrem.fromEquirectangular(env);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.22;
      scene.environmentRotation.set(0, THREE.MathUtils.degToRad(140), 0);
      env.dispose();
      pmrem.dispose();

      // Blender Z-up (x, y, z) -> three Y-up (x, z, -y)
      const yUp = (x: number, y: number, z: number) => new THREE.Vector3(x, z, -y);
      const spot = (pos: InstanceType<typeof THREE.Vector3>, intensity: number, angleDeg: number, color: number) => {
        const s = new THREE.SpotLight(color, intensity, 0, THREE.MathUtils.degToRad(angleDeg), 0.85, 2);
        s.position.copy(pos);
        s.target.position.set(0, 1.4, 0);
        scene.add(s, s.target);
        return s;
      };
      const key = spot(yUp(-7.5, -2.0, 6.0), 650, 38, 0xfff7ee);
      key.castShadow = true;
      key.shadow.mapSize.set(2048, 2048);
      key.shadow.camera.near = 3;
      key.shadow.camera.far = 30;
      key.shadow.bias = -0.0004;
      key.shadow.normalBias = 0.02;
      key.shadow.radius = 3;
      spot(yUp(6.0, 6.5, 4.2), 420, 20, 0xcfe0ff);
      spot(yUp(-7.0, 4.5, 3.4), 260, 22, 0xd9e6ff);
      const fill = new THREE.DirectionalLight(0xe6edff, 0.22);
      fill.position.set(0, 10, 0);
      scene.add(fill);
      // red spill from the block onto the floor (the crystals light the scene in Cycles)
      const ember = new THREE.PointLight(0xff2a10, 0, 9, 2);
      ember.position.set(0, 0.5, 0);
      scene.add(ember);

      // ---------------------------------------------------------------- floor
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(140, 140),
        new THREE.MeshStandardMaterial({
          map: T.floor_map,
          normalMap: T.floor_nor,
          color: new THREE.Color(0.028, 0.03, 0.034),
          roughness: 0.88,
          metalness: 0,
          normalScale: new THREE.Vector2(0.7, 0.7)
        })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      scene.add(floor);

      // ---------------------------------------------------------------- materials
      const RED = new THREE.Color(1.0, 0.045, 0.02);
      const rock = (k: "rockA" | "rockB", tint: number) =>
        new THREE.MeshStandardMaterial({
          map: T[`${k}_map`],
          normalMap: T[`${k}_nor`],
          roughnessMap: T[`${k}_rough`],
          color: new THREE.Color(tint, tint, tint * 1.06),
          roughness: 1.0,
          metalness: 0,
          normalScale: new THREE.Vector2(1.4, 1.4),
          emissive: RED,
          emissiveMap: T.cracks,
          emissiveIntensity: 0
        });
      const base: Record<string, InstanceType<typeof THREE.MeshStandardMaterial>> = {
        Rock_Basalt_A: rock("rockA", 0.1),
        Rock_Basalt_B: rock("rockB", 0.085),
        Crystal_Emissive_Red: new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(0.42, 0.006, 0.003),
          roughness: 0.32,
          metalness: 0,
          clearcoat: 0.25,
          clearcoatRoughness: 0.3,
          specularIntensity: 1,
          ior: 1.56,
          emissive: new THREE.Color(1.0, 0.018, 0.006),
          emissiveMap: T.facets,
          emissiveIntensity: 0
        }),
        Core_Emissive: new THREE.MeshStandardMaterial({
          color: new THREE.Color(0.02, 0, 0),
          emissive: new THREE.Color(1.0, 0.02, 0.006),
          emissiveMap: T.embers,
          emissiveIntensity: 0
        })
      };
      // how strongly each material turns glow into light, per object (as in the Blender shaders)
      const GAIN: Record<string, number> = { Rock_Basalt_A: 2.2, Rock_Basalt_B: 2.2, Crystal_Emissive_Red: 1.0, Core_Emissive: 0.5 };

      const root = gltf.scene;
      const owned: { dispose(): void }[] = [];
      type Glowing = { mats: InstanceType<typeof THREE.MeshStandardMaterial>[]; gains: number[] };
      const byName = new Map<string, Glowing>();
      root.traverse((o) => {
        const mesh = o as InstanceType<typeof THREE.Mesh>;
        if (!mesh.isMesh) return;
        const src = mesh.material as InstanceType<typeof THREE.Material>;
        const proto = base[src.name] ?? base.Rock_Basalt_A;
        const mat = proto.clone(); // per object: each one glows on its own schedule
        owned.push(mat);
        src.dispose();
        mesh.material = mat;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        // the named node is the mesh itself, or its parent for multi-material meshes
        const node = mesh.name.startsWith("DebrisField") || !mesh.name ? mesh.parent ?? mesh : mesh;
        const g = byName.get(node.name) ?? { mats: [], gains: [] };
        // crystals don't all burn alike: some smoulder, some blaze
        const vary = src.name === "Crystal_Emissive_Red" ? 0.3 + 1.1 * hash(node.name) : 1;
        g.mats.push(mat);
        g.gains.push((GAIN[src.name] ?? 6) * vary);
        byName.set(node.name, g);
      });
      scene.add(root);
      const core = root.getObjectByName("Core");
      if (core) core.traverse((o) => ((o as InstanceType<typeof THREE.Mesh>).castShadow = false));

      // animation: one clip per object in the file, merged and driven by the scroll position
      const mixer = new THREE.AnimationMixer(root);
      const clip = new THREE.AnimationClip("blockup", -1, gltf.animations.flatMap((c) => c.tracks));
      const action = mixer.clipAction(clip).play();
      const duration = clip.duration;

      // timeline: camera path + glow
      const F = meta.frames;
      const cam = new Float32Array(timeline, 0, F * 6);
      const glow = new Uint8Array(timeline, F * 6 * 4, F * meta.glowObjects.length);
      const glowTargets = meta.glowObjects.map((n) => byName.get(n) ?? null);
      const glowScale = meta.glowMax / 255;

      const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 200);
      const hfov = 2 * Math.atan(meta.sensorMm / 2 / meta.lensMm);

      // ---------------------------------------------------------------- post
      const composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.28, 1.4);
      composer.addPass(bloom);
      composer.addPass(new OutputPass());

      // ---------------------------------------------------------------- state
      let target = reduced ? 1 : 0; // 0..1 along the film, from the scroll
      let shown = target;
      let sectionTop = 0;
      let run = 1;
      let raf = 0;
      let last = 0;
      let px = 0; // pointer parallax target, -1..1
      let py = 0;
      let cx = 0; // eased parallax
      let cy = 0;
      let shownPct = -1;
      let frames = 0;
      let fpsT = performance.now();

      const camPos = new THREE.Vector3();
      const camTgt = new THREE.Vector3();
      const tmpA = new THREE.Vector3();
      const tmpB = new THREE.Vector3();
      const right = new THREE.Vector3();

      const apply = (p: number) => {
        const f = Math.min(F - 1, Math.max(0, p * (F - 1)));
        // set the time directly: setTime(duration) would wrap a looping action back to 0
        action.time = Math.min(duration * 0.99999, f / meta.fps);
        mixer.update(0);
        const a = Math.floor(f);
        const b = Math.min(F - 1, a + 1);
        const k = f - a;
        // camera
        tmpA.fromArray(cam, a * 6).lerp(tmpB.fromArray(cam, b * 6), k);
        camPos.copy(tmpA);
        tmpA.fromArray(cam, a * 6 + 3).lerp(tmpB.fromArray(cam, b * 6 + 3), k);
        camTgt.copy(tmpA);
        // glow
        let blockGlow = 0;
        const n = glowTargets.length;
        for (let i = 0; i < n; i++) {
          const g = glowTargets[i];
          if (!g) continue;
          const v = (glow[a * n + i] * (1 - k) + glow[b * n + i] * k) * glowScale;
          for (let j = 0; j < g.mats.length; j++) g.mats[j].emissiveIntensity = v * g.gains[j];
          blockGlow += v;
        }
        // the core only shows once the block encloses it (never as a thin glowing plate)
        if (core) core.visible = core.scale.y > 0.05;
        ember.intensity = p > 0.15 ? Math.min(30, (blockGlow / n) * 30) * Math.min(1, (p - 0.15) * 3) : 0;
      };

      const place = () => {
        right.subVectors(camTgt, camPos).cross(camera.up).normalize();
        camera.position.copy(camPos).addScaledVector(right, cx * PARALLAX).add(tmpA.set(0, cy * PARALLAX * 0.6, 0));
        camera.lookAt(camTgt);
      };

      const resize = () => {
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        composer.setSize(w, h);
        camera.aspect = w / h;
        // keep the film's horizontal framing; tall screens see more above and below
        camera.fov = Math.min(70, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hfov / 2) / camera.aspect)));
        camera.updateProjectionMatrix();
        sectionTop = section.getBoundingClientRect().top + window.scrollY;
        run = Math.max(1, section.offsetHeight - window.innerHeight);
      };

      const render = () => {
        apply(shown);
        place();
        composer.render();
        frames++;
        const now = performance.now();
        if (now - fpsT > 1000) {
          setFps(Math.round((frames * 1000) / (now - fpsT)));
          frames = 0;
          fpsT = now;
        }
        const pct = Math.round(shown * 100);
        if (pct !== shownPct) setProgress((shownPct = pct));
      };

      const tick = (now: number) => {
        const dt = Math.min(64, now - last || 16);
        last = now;
        const e = 1 - Math.exp(-dt / SMOOTH_MS);
        shown += (target - shown) * e;
        if (Math.abs(target - shown) < 0.0004) shown = target;
        cx += (px - cx) * e * 0.6;
        cy += (py - cy) * e * 0.6;
        if (Math.abs(px - cx) < 0.001) cx = px;
        if (Math.abs(py - cy) < 0.001) cy = py;
        render();
        raf = shown === target && cx === px && cy === py ? 0 : requestAnimationFrame(tick);
      };
      const wake = () => {
        if (!raf) {
          last = performance.now();
          raf = requestAnimationFrame(tick);
        }
      };

      const readScroll = () => {
        if (reduced) return;
        target = Math.min(1, Math.max(0, (window.scrollY - sectionTop) / run));
      };
      const onScroll = () => {
        readScroll();
        wake();
      };
      const onPointer = (e: PointerEvent) => {
        if (e.pointerType !== "mouse" || reduced) return;
        px = (e.clientX / window.innerWidth) * 2 - 1;
        py = (e.clientY / window.innerHeight) * 2 - 1;
        wake();
      };

      resize();
      readScroll();
      shown = target;
      render();
      setStatus("ready");
      report(1);
      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("pointermove", onPointer, { passive: true });
      const unwatch = watchLayout([canvas], () => {
        resize();
        readScroll();
        wake();
        if (!raf) render();
      });

      cleanup = () => {
        cancelAnimationFrame(raf);
        window.removeEventListener("scroll", onScroll);
        window.removeEventListener("pointermove", onPointer);
        unwatch();
        mixer.stopAllAction();
        root.traverse((o) => {
          const mesh = o as InstanceType<typeof THREE.Mesh>;
          if (mesh.isMesh) mesh.geometry.dispose();
        });
        owned.forEach((m) => m.dispose());
        Object.values(base).forEach((m) => m.dispose());
        Object.values(T).forEach((t) => t.dispose());
        floor.geometry.dispose();
        (floor.material as InstanceType<typeof THREE.Material>).dispose();
        envRT.dispose();
        draco.dispose();
        composer.dispose();
        renderer.dispose();
      };
      if (disposed) cleanup();
    })();

    return () => {
      disposed = true;
      cleanup();
    };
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
              <span>{fps} fps</span>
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

/** Stable 0..1 from a name, for per-object variation. */
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}
