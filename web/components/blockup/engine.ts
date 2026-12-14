import { trackLoad } from "@/lib/loading";
import { watchLayout } from "@/lib/watchLayout";

/*
 * The blockup scene, rendered live with three.js. A corrupted block of basalt bricks with a
 * glowing orange S cut into every face is assembled chunk by chunk by a swarm of cube-bots;
 * scrolling drives the timeline.
 *
 * Source: the Blender scene in E:\s15\3Ds\models\snv\blockup, exported by
 * scripts/export_web3d.py into /public/hero/blockup:
 *   blockup.glb    chunks, bots, debris, core (Draco) + baked transform animation
 *   timeline.bin   per frame: camera position + target, then every object's glow (uint8)
 *   scene.json     frame count, fps, glow object order
 *   tex/, env.hdr  PBR maps, baked crack / facet / ember maps, studio HDRI
 * Materials, lights, fog and post are rebuilt here: Blender's node trees don't survive glTF.
 * Getting close to the Cycles render in a rasteriser:
 *   - MSAA on the post chain, GTAO for contact shadows and crevices, AO maps on the stone
 *   - depth of field from the real lens (50 mm, f/2, focus on the block), like the render
 *   - crystals are coated glass with a parallax interior: emission is sampled at several
 *     depths along the view ray, so the fractures sit inside the crystal (real transmission
 *     cost a whole extra scene pass for little visible gain in the recessed S)
 *   - emissive surfaces light nothing here, so small orange lights sit in the mouth of each
 *     S bar and follow its glow, lighting the groove walls and the floor as in Cycles
 *   - AgX tone mapping + the "Punchy" look (contrast, saturation) Blender renders with,
 *     then grain, vignette and slight lens fringing
 * Pointer interaction: under the mouse (or a finger on touch screens) the cubes float apart.
 * Chunks of the block drift out from its centre, the floor's debris cubes lift off the
 * ground and spread away from the pointer, all bobbing gently; when the pointer leaves they
 * settle back. The mixer only writes a transform when its animated value changes, so each
 * frame's float offset is undone before the mixer runs (unfloat) and re-applied after it.
 * The debris field is instanced (debris.bin) so every cube can move on its own.
 * Frames are drawn on demand (scroll, pointer), not in a constant loop.
 */

export const BASE = "/hero/blockup";
const DRACO = `${BASE}/draco/`;
const SMOOTH_MS = 140; // playhead easing on top of the page's smooth scroll
const PARALLAX = 0.45; // metres the camera drifts with the pointer
// Floating apart under the pointer
const FLOAT_R = 0.48; // radius of influence, in screen half-heights
const FLOAT_IN_MS = 160; // cubes rise this quickly...
const FLOAT_OUT_MS = 900; // ...and settle back this slowly
const EXPLODE = 0.2; // block chunks drift out from its centre by this share of their distance
const CHUNK_SPREAD = 0.34; // metres block chunks move away from the pointer, across the screen
const CHUNK_LIFT = 0.22; // metres block chunks rise
const BOB = 0.35; // share of the float that breathes up and down while held
const DEBRIS_LIFT = 0.38; // metres a floor cube rises (plus its own size)
const DEBRIS_SPREAD = 0.42; // metres floor cubes move away from the pointer
const TOUCH_HOLD_MS = 900; // touch has no hover: cubes stay afloat this long after the finger lifts
const TALL_ZOOM = 1.6; // portrait screens: match blockup/scripts/render_poster.py (80 mm)

type SceneMeta = {
  version?: string;
  sLights: { pos: [number, number, number]; obj: string; normal: [number, number, number] }[];
  fstop: number;
  frames: number;
  fps: number;
  glowMax: number;
  glowObjects: string[];
  lensMm: number;
  /** Per-frame focal length when the lens is animated (mm); else lensMm throughout. */
  lensTrack?: number[];
  sensorMm: number;
};

export type BlockupStatus = "ready" | "error";

export type BlockupOptions = {
  /** The tall scroll section; its scroll progress drives the timeline. */
  section: HTMLElement;
  canvas: HTMLCanvasElement;
  /** Splash-curtain task id (lib/loading); null to not hold the curtain for the scene. */
  trackId?: string | null;
  onStatus?: (status: BlockupStatus) => void;
  /** Download progress, 0..100. */
  onLoad?: (pct: number) => void;
  /** Timeline position on screen, 0..100. */
  onProgress?: (pct: number) => void;
};

/** Starts the scene in the canvas; returns a function that tears it down. */
export function startBlockup(opts: BlockupOptions): () => void {
  // null: don't hold the splash curtain for the scene (its matching still shows meanwhile)
  const report = opts.trackId === null ? () => {} : trackLoad(opts.trackId ?? "blockup-3d", 3);
  // (the hero registers its task early with the same id and weight; trackLoad reuses it)
  const { section, canvas } = opts;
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
    const { ShaderPass } = await import("three/addons/postprocessing/ShaderPass.js");
    const { GTAOPass } = await import("three/addons/postprocessing/GTAOPass.js");
    const { BokehPass } = await import("three/addons/postprocessing/BokehPass.js");
    const { RoundedBoxGeometry } = await import("three/addons/geometries/RoundedBoxGeometry.js");
    if (disposed) return;
    // phones and small GPUs skip the costly passes (AO, depth of field, glass)
    const hq = !window.matchMedia("(pointer: coarse)").matches && (navigator.hardwareConcurrency ?? 4) >= 4;
    // dev: ?fx=ao,dof,msaa,spill,shadow switches effects off; ?bench exposes window.__blockupBench()
    const off = new Set((new URLSearchParams(window.location.search).get("fx") ?? "").split(","));

    // ---------------------------------------------------------------- renderer
    let renderer: InstanceType<typeof THREE.WebGLRenderer>;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    } catch {
      opts.onStatus?.("error");
      report(1);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, hq ? 1.5 : 1.25));
    // AgX as in Blender (exposure +0.2 EV); the "Punchy" look is applied in the grade pass
    renderer.toneMapping = THREE.AgXToneMapping;
    renderer.toneMappingExposure = 1.15;
    // phones: no shadow map. The scene is ~870 separately animated pieces, and the shadow pass
    // draws them all a second time each frame (measured: 40 -> 30 ms a frame on a slowed phone)
    renderer.shadowMap.enabled = hq && !off.has("shadow");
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
    const partsTotal = 17;
    const bump = () => {
      parts++;
      const p = Math.min(1, parts / partsTotal);
      // downloads are 90% of the work; the last 10% (building the scene, compiling its
      // shaders) is reported when the first frame is drawn, so the splash lifts onto a live scene
      report(p * 0.9);
      opts.onLoad?.(Math.round(p * 100));
    };
    const texLoader = new THREE.TextureLoader(manager);
    const tex = (name: string, srgb: boolean, repeat: number) =>
      new Promise<InstanceType<typeof THREE.Texture>>((resolve, reject) =>
        texLoader.load(
          `${BASE}/tex/${name}?v=${ver}`,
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
    let ver = "0"; // export version: same file names on every export, so URLs carry it
    let timeline: ArrayBuffer;
    let debrisBuf: ArrayBuffer;
    let gltf: Awaited<ReturnType<typeof gltfLoader.loadAsync>>;
    let env: InstanceType<typeof THREE.DataTexture>;
    const T: Record<string, InstanceType<typeof THREE.Texture>> = {};
    try {
      const texList: [string, string, boolean, number][] = [
        ["rockA_map", "rockA_diffuse.jpg", true, 2.4],
        ["rockA_nor", "rockA_nor.jpg", false, 2.4],
        ["rockA_rough", "rockA_rough.jpg", false, 2.4],
        ["rockA_ao", "rockA_ao.jpg", false, 2.4],
        ["rockB_map", "rockB_diffuse.jpg", true, 2.0],
        ["rockB_nor", "rockB_nor.jpg", false, 2.0],
        ["rockB_rough", "rockB_rough.jpg", false, 2.0],
        ["rockB_ao", "rockB_ao.jpg", false, 2.0],
        ["floor_map", "floor_diffuse.jpg", true, 33],
        ["floor_nor", "floor_nor.jpg", false, 33],
        ["cracks", "cracks.png", false, 0.9],
        ["facets", "facets.png", false, 2.2],
        ["embers", "embers.png", false, 1]
      ];
      const m: SceneMeta = await fetch(`${BASE}/scene.json`, { cache: "no-cache" }).then((r) =>
        r.ok ? r.json() : Promise.reject(r.status)
      );
      ver = m.version ?? "0";
      const [tl, db, g, e] = await Promise.all([
        fetch(`${BASE}/timeline.bin?v=${ver}`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))),
        fetch(`${BASE}/debris.bin?v=${ver}`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))),
        gltfLoader.loadAsync(`${BASE}/blockup.glb?v=${ver}`).then((x) => (bump(), x)),
        new HDRLoader(manager).loadAsync(`${BASE}/env.hdr?v=${ver}`).then((x) => (bump(), x)),
        ...texList.map(([k, f, s, r]) => tex(f, s, r).then((t) => (T[k] = t)))
      ]);
      meta = m;
      timeline = tl;
      debrisBuf = db;
      gltf = g;
      env = e;
      bump();
      bump();
    } catch {
      if (!disposed) opts.onStatus?.("error");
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
    scene.environmentIntensity = 0.3;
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
    const key = spot(yUp(-7.5, -2.0, 6.0), 1000, 40, 0xfff7ee);
    key.castShadow = true;
    // phones: a quarter of the shadow map's pixels (it is redrawn every frame)
    key.shadow.mapSize.set(hq ? 2048 : 1024, hq ? 2048 : 1024);
    key.shadow.camera.near = 3;
    key.shadow.camera.far = 30;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 5;
    spot(yUp(6.0, 6.5, 4.2), 420, 20, 0xcfe0ff);
    spot(yUp(-7.0, 4.5, 3.4), 260, 22, 0xd9e6ff);
    const fill = new THREE.DirectionalLight(0xe6edff, 0.22);
    fill.position.set(0, 10, 0);
    scene.add(fill);
    // orange spill from the block onto the floor (the crystals light the scene in Cycles)
    const ember = new THREE.PointLight(0xff6a1a, 0, 9, 2);
    ember.position.set(0, 0.5, 0);
    scene.add(ember);
    // glow spill from the S grooves, only on faces the camera ever sees
    const camStart = new THREE.Vector3();
    const camEnd = new THREE.Vector3();
    const spill: { light: InstanceType<typeof THREE.PointLight>; obj: string }[] = [];

    // ---------------------------------------------------------------- floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 140),
      new THREE.MeshStandardMaterial({
        map: T.floor_map,
        normalMap: T.floor_nor,
        color: new THREE.Color(0.045, 0.047, 0.052),
        roughness: 0.88,
        metalness: 0,
        normalScale: new THREE.Vector2(0.7, 0.7)
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // ---------------------------------------------------------------- materials
    const ORANGE = new THREE.Color(1.0, 0.22, 0.03);
    const rock = (k: "rockA" | "rockB", tint: number) =>
      new THREE.MeshStandardMaterial({
        map: T[`${k}_map`],
        normalMap: T[`${k}_nor`],
        roughnessMap: T[`${k}_rough`],
        aoMap: T[`${k}_ao`],
        aoMapIntensity: 1,
        color: new THREE.Color(tint, tint, tint * 1.06),
        roughness: 1.0,
        metalness: 0,
        normalScale: new THREE.Vector2(1.4, 1.4),
        emissive: ORANGE,
        emissiveMap: T.cracks,
        emissiveIntensity: 0
      });
    const base: Record<string, InstanceType<typeof THREE.MeshStandardMaterial>> = {
      Rock_Basalt_A: rock("rockA", 0.1),
      Rock_Basalt_B: rock("rockB", 0.085),
      // dark orange glass: its colour is the light inside it (parallax interior below)
      Crystal_Emissive: new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(0.12, 0.025, 0.004),
        roughness: 0.12,
        metalness: 0,
        clearcoat: 0.6,
        clearcoatRoughness: 0.06,
        specularIntensity: 1,
        ior: 1.56,
        emissive: new THREE.Color(1.0, 0.24, 0.025),
        emissiveIntensity: 0
      }),
      Core_Emissive: new THREE.MeshStandardMaterial({
        color: new THREE.Color(0.02, 0.006, 0),
        emissive: new THREE.Color(1.0, 0.2, 0.02),
        emissiveMap: T.embers,
        emissiveIntensity: 0
      })
    };
    // how strongly each material turns glow into light, per object (as in the Blender shaders)
    const GAIN: Record<string, number> = { Rock_Basalt_A: 0.45, Rock_Basalt_B: 0.45, Crystal_Emissive: 0.42, Core_Emissive: 0.5 };

    // Parallax interior: the fracture/molten map is sampled (triplanar, object space) at
    // several depths along the view ray, so the light pattern sits inside the crystal
    const facetTex = T.facets;
    const crystalShader = (seed: number) => (shader: { uniforms: Record<string, { value: unknown }>; vertexShader: string; fragmentShader: string }) => {
      shader.uniforms.uFacets = { value: facetTex };
      shader.uniforms.uSeed = { value: new THREE.Vector3(seed * 7.1, seed * 3.7, seed * 5.3) };
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying vec3 vObjPos;\nvarying vec3 vObjNrm;\nvarying vec3 vObjView;"
        )
        .replace(
          "#include <project_vertex>",
          `#include <project_vertex>
          vObjPos = transformed;
          vObjNrm = objectNormal;
          #ifdef USE_INSTANCING
            vObjView = transformed - (inverse(modelMatrix * instanceMatrix) * vec4(cameraPosition, 1.0)).xyz;
          #else
            vObjView = transformed - (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
          #endif`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
          uniform sampler2D uFacets;
          uniform vec3 uSeed;
          varying vec3 vObjPos;
          varying vec3 vObjNrm;
          varying vec3 vObjView;
          float triFacet(vec3 p, vec3 w) {
            return texture2D(uFacets, p.yz).r * w.x + texture2D(uFacets, p.xz).r * w.y + texture2D(uFacets, p.xy).r * w.z;
          }
          float innerGlow() {
            vec3 n = normalize(vObjNrm);
            vec3 w = pow(abs(n), vec3(4.0));
            w /= (w.x + w.y + w.z);
            vec3 v = normalize(vObjView);
            float acc = 0.0;
            float sum = 0.0;
            for (int i = 0; i < 4; i++) {
              float d = float(i) * 0.05;
              float k = 1.0 / (1.0 + float(i) * 0.6);
              acc += triFacet((vObjPos + v * d) * 2.6 + uSeed, w) * k;
              sum += k;
            }
            float facing = abs(dot(n, v));
            return (acc / sum) * (0.45 + 0.9 * facing) * 1.5;
          }`
        )
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= innerGlow();");
    };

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
      if (src.name === "Crystal_Emissive") {
        mat.onBeforeCompile = crystalShader(hash(o.name || o.parent?.name || "x"));
        mat.customProgramCacheKey = () => "blockup-crystal";
      }
      owned.push(mat);
      src.dispose();
      mesh.material = mat;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      // the named node is the mesh itself, or its parent for multi-material meshes
      const node = mesh.name.startsWith("DebrisField") || !mesh.name ? mesh.parent ?? mesh : mesh;
      const g = byName.get(node.name) ?? { mats: [], gains: [] };
      // crystals don't all burn alike: some smoulder, some blaze
      const vary = src.name === "Crystal_Emissive" ? 0.55 + 0.6 * hash(node.name) : 1;
      g.mats.push(mat);
      g.gains.push((GAIN[src.name] ?? 6) * vary);
      byName.set(node.name, g);
    });
    scene.add(root);

    // ---------------------------------------------------------------- debris field (instanced)
    // Same look as the chunks, with the maps scaled down to the small cubes
    const small = (t: InstanceType<typeof THREE.Texture>, repeat: number) => {
      const c = t.clone();
      c.repeat.set(repeat, repeat);
      ownedTex.push(c);
      return c;
    };
    const ownedTex: InstanceType<typeof THREE.Texture>[] = [];
    const debrisMats = [
      Object.assign(base.Rock_Basalt_A.clone(), {
        map: small(T.rockA_map, 0.35),
        normalMap: small(T.rockA_nor, 0.35),
        roughnessMap: small(T.rockA_rough, 0.35),
        aoMap: small(T.rockA_ao, 0.35),
        emissiveMap: small(T.cracks, 0.3)
      }),
      Object.assign(base.Rock_Basalt_B.clone(), {
        map: small(T.rockB_map, 0.3),
        normalMap: small(T.rockB_nor, 0.3),
        roughnessMap: small(T.rockB_rough, 0.3),
        aoMap: small(T.rockB_ao, 0.3),
        emissiveMap: small(T.cracks, 0.3)
      }),
      base.Crystal_Emissive.clone()
    ];
    debrisMats[2].onBeforeCompile = crystalShader(0.37);
    debrisMats[2].customProgramCacheKey = () => "blockup-crystal";
    owned.push(...debrisMats);
    byName.set("DebrisField", {
      mats: debrisMats,
      gains: [GAIN.Rock_Basalt_A, GAIN.Rock_Basalt_B, GAIN.Crystal_Emissive]
    });
    const cubeGeo = new RoundedBoxGeometry(1, 1, 1, hq ? 2 : 1, 0.06);
    const D = new Float32Array(debrisBuf);
    const debrisCount = D.length / 17;
    // split by material; each cube remembers its mesh, slot, rest matrix and centre
    const perMat = [0, 0, 0];
    for (let i = 0; i < debrisCount; i++) perMat[D[i * 17 + 16]]++;
    const debrisMeshes = debrisMats.map((m, k) => {
      const im = new THREE.InstancedMesh(cubeGeo, m, perMat[k]);
      im.castShadow = true;
      im.receiveShadow = true;
      im.frustumCulled = false; // floating cubes leave the rest bounds
      scene.add(im);
      return im;
    });
    const debrisRest: InstanceType<typeof THREE.Matrix4>[] = [];
    const debrisSlot = new Uint16Array(debrisCount);
    const debrisMesh = new Uint8Array(debrisCount);
    const debrisSize = new Float32Array(debrisCount);
    const fill2 = [0, 0, 0];
    for (let i = 0; i < debrisCount; i++) {
      const k = D[i * 17 + 16];
      const m = new THREE.Matrix4().fromArray(D, i * 17);
      debrisRest.push(m);
      debrisMesh[i] = k;
      debrisSlot[i] = fill2[k]++;
      debrisSize[i] = new THREE.Vector3().setFromMatrixScale(m).y;
      debrisMeshes[k].setMatrixAt(debrisSlot[i], m);
    }
    debrisMeshes.forEach((im) => (im.instanceMatrix.needsUpdate = true));
    const debrisInfl = new Float32Array(debrisCount);

    // block chunks and bots: animated nodes that also float apart
    type Floater = {
      obj: InstanceType<typeof THREE.Object3D>;
      infl: number;
      phase: number;
      chunk: boolean;
      // the animated pose under the float offset, restored before the mixer runs
      pos: InstanceType<typeof THREE.Vector3>;
      quat: InstanceType<typeof THREE.Quaternion>;
      moved: boolean;
    };
    const floaters: Floater[] = [];
    root.traverse((o) => {
      if (o.name.startsWith("Chunk_") || o.name.startsWith("Bot_"))
        floaters.push({
          obj: o,
          infl: 0,
          phase: hash(o.name) * 6.283,
          chunk: o.name.startsWith("Chunk_"),
          pos: new THREE.Vector3(),
          quat: new THREE.Quaternion(),
          moved: false
        });
    });
    /** Put floated objects back on their animated pose (before the mixer runs). */
    const unfloat = () => {
      for (const f of floaters) {
        if (!f.moved) continue;
        f.obj.position.copy(f.pos);
        f.obj.quaternion.copy(f.quat);
        f.moved = false;
      }
    };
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
    const tmp0 = new THREE.Vector3();

    const glowIndex = new Map(meta.glowObjects.map((n, i) => [n, i]));
    camStart.fromArray(cam, 0);
    camEnd.fromArray(cam, (F - 1) * 6);
    for (const L of meta.sLights) {
      const pos = new THREE.Vector3(...L.pos);
      const nrm = new THREE.Vector3(...L.normal);
      const seen = [camStart, camEnd].some((c) => nrm.dot(tmp0.subVectors(c, pos)) > 0);
      if (!seen || off.has("spill")) continue;
      const light = new THREE.PointLight(0xff7a26, 0, 2.4, 2);
      light.position.copy(pos);
      scene.add(light);
      spill.push({ light, obj: L.obj });
    }

    const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 200);
    let lensMm = meta.lensTrack?.[0] ?? meta.lensMm; // focal length at the current frame
    let viewW = 1; // canvas size the projection was last set for
    let viewH = 1;

    // ---------------------------------------------------------------- post
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: hq && !off.has("msaa") ? 4 : 0 });
    const composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(scene, camera));
    let gtao: InstanceType<typeof GTAOPass> | null = null;
    let bokeh: InstanceType<typeof BokehPass> | null = null;
    if (hq && !off.has("ao")) {
      gtao = new GTAOPass(scene, camera, 1, 1);
      gtao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.5, thickness: 1.2, scale: 1.2, samples: 8 });
      gtao.blendIntensity = 1;
      composer.addPass(gtao);
    }
    if (hq && !off.has("dof")) {
      bokeh = new BokehPass(scene, camera, { focus: 13, aperture: 0.0003, maxblur: 0.012 });
      composer.addPass(bokeh);
    }
    const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.24, 0.35, 1.3);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    // Blender's "AgX - Punchy" look (contrast + saturation), then film grain, vignette and a
    // touch of lateral chromatic aberration. Runs on display-referred values.
    const grade = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) } },
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float uTime;
        uniform vec2 uRes;
        varying vec2 vUv;
        void main() {
          vec2 d = vUv - 0.5;
          float r2 = dot(d, d);
          vec3 c;
          c.r = texture2D(tDiffuse, vUv - d * r2 * 0.012).r;
          c.g = texture2D(tDiffuse, vUv).g;
          c.b = texture2D(tDiffuse, vUv + d * r2 * 0.012).b;
          c = pow(max(c, 0.0), vec3(1.18));
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = max(mix(vec3(l), c, 1.32), 0.0);
          c *= mix(1.0, smoothstep(0.95, 0.2, length(d * vec2(1.0, 0.82))), 0.42);
          float n = fract(sin(dot(vUv * uRes + uTime * 61.7, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
          c += n * (0.018 + 0.03 * (1.0 - l));
          gl_FragColor = vec4(c, 1.0);
        }`
    });
    composer.addPass(grade);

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
      if (meta.lensTrack) {
        const lt = meta.lensTrack;
        const mm = lt[Math.min(a, lt.length - 1)] * (1 - k) + lt[Math.min(b, lt.length - 1)] * k;
        if (Math.abs(mm - lensMm) > 1e-3) {
          lensMm = mm;
          project();
        }
      }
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
      for (const sp of spill) {
        const i = glowIndex.get(sp.obj);
        const v = i === undefined ? 0 : (glow[a * n + i] * (1 - k) + glow[b * n + i] * k) * glowScale;
        sp.light.intensity = v * 0.9;
      }
      // the core only shows once the block encloses it (never as a thin glowing plate)
      if (core) core.visible = core.scale.y > 0.05;
      ember.intensity = p > 0.15 ? Math.min(30, (blockGlow / n) * 30) * Math.min(1, (p - 0.15) * 3) : 0;
    };

    const place = () => {
      right.subVectors(camTgt, camPos).cross(camera.up).normalize();
      camera.position.copy(camPos).addScaledVector(right, cx * PARALLAX).add(tmpA.set(0, cy * PARALLAX * 0.6, 0));
      camera.lookAt(camTgt);
      if (bokeh) {
        // the real lens: circle of confusion of a 50 mm f/2 focused on the block, in the
        // pass's units (blur grows linearly with distance from the focus plane)
        const S = camera.position.distanceTo(camTgt);
        const f = lensMm / 1000;
        const coc = (f * f) / (meta.fstop * (S - f)) / (meta.sensorMm / 1000);
        const u = bokeh.uniforms as Record<string, { value: number }>;
        u.focus.value = S;
        u.aperture.value = (1.6 * coc) / (0.4 * S);
      }
    };

    /** Projection from the film's lens: keep its horizontal framing; tall screens zoom in
     *  (TALL_ZOOM: 1.6x the focal length) so the block isn't lost in the middle, and see more
     *  above and below. */
    const project = () => {
      camera.aspect = viewW / viewH;
      const hfov = 2 * Math.atan(meta.sensorMm / 2 / lensMm);
      const zoom = camera.aspect < 1 ? TALL_ZOOM : 1;
      camera.fov = Math.min(70, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hfov / 2) / zoom / camera.aspect)));
      camera.updateProjectionMatrix();
    };

    const resize = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      composer.setSize(w, h);
      const pr = renderer.getPixelRatio();
      grade.uniforms.uRes.value.set(w * pr, h * pr);
      viewW = w;
      viewH = h;
      project();
      sectionTop = section.getBoundingClientRect().top + window.scrollY;
      run = Math.max(1, section.offsetHeight - window.innerHeight);
    };

    // ---------------------------------------------------------------- floating apart
    const ptr = { x: 0, y: 0, active: false }; // pointer in normalised device coordinates
    let releaseTimer = 0;
    let floating = false; // anything currently off its rest pose
    const ndc = new THREE.Vector3();
    const camRight = new THREE.Vector3();
    const camUp = new THREE.Vector3();
    const offset = new THREE.Vector3();
    const wob = new THREE.Euler();
    const wobQ = new THREE.Quaternion();
    const wobM = new THREE.Matrix4();
    const mtx = new THREE.Matrix4();
    const BLOCK_CENTRE = new THREE.Vector3(0, 1.6, 0);
    const smoothstep = (a: number, b: number, x: number) => {
      const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    /** Influence target for a point: 1 under the pointer, 0 beyond FLOAT_R. Also leaves the
     *  screen-space direction from the pointer in (sx, sy). */
    let sx = 0;
    let sy = 0;
    const aim = (p: InstanceType<typeof THREE.Vector3>) => {
      ndc.copy(p).project(camera);
      if (!ptr.active || ndc.z > 1) return 0;
      const dx = (ndc.x - ptr.x) * camera.aspect;
      const dy = ndc.y - ptr.y;
      const d = Math.hypot(dx, dy) || 1e-4;
      sx = dx / d;
      sy = dy / d;
      return smoothstep(FLOAT_R, FLOAT_R * 0.2, d);
    };
    const ease = (cur: number, to: number, dt: number) => {
      const next = cur + (to - cur) * (1 - Math.exp(-dt / (to > cur ? FLOAT_IN_MS : FLOAT_OUT_MS)));
      return next < 0.002 && to === 0 ? 0 : next;
    };
    const floatStep = (dt: number) => {
      if (reduced || (!ptr.active && !floating)) return; // nothing afloat: no per-cube work
      const t = performance.now() / 1000;
      camera.updateMatrixWorld();
      camRight.setFromMatrixColumn(camera.matrixWorld, 0);
      camUp.setFromMatrixColumn(camera.matrixWorld, 1);
      let any = false;
      let maxChunk = 0;
      // chunks and bots: pose comes from the animation each frame, the float goes on top
      for (const f of floaters) {
        const o = f.obj;
        f.infl = ease(f.infl, aim(o.position), dt);
        if (!f.infl) continue;
        any = true;
        f.pos.copy(o.position);
        f.quat.copy(o.quaternion);
        f.moved = true;
        const k = f.infl;
        const bob = Math.sin(t * 1.7 + f.phase);
        if (f.chunk) {
          // drift out from the block's centre (gaps open between neighbours) and a little up
          offset.subVectors(o.position, BLOCK_CENTRE).multiplyScalar(EXPLODE * k * (1 + 0.2 * bob));
          offset.y += CHUNK_LIFT * k * (1 + BOB * bob);
          maxChunk = Math.max(maxChunk, k);
          // and away from the pointer across the screen, so the gaps open where you look
          offset.addScaledVector(camRight, sx * CHUNK_SPREAD * k).addScaledVector(camUp, sy * CHUNK_SPREAD * k);
        } else {
          offset.set(0, 0.45 * k * (1 + BOB * bob), 0).addScaledVector(camRight, sx * 0.35 * k).addScaledVector(camUp, sy * 0.35 * k);
        }
        o.position.add(offset);
        wob.set(0.32 * k * Math.sin(t * 1.1 + f.phase), 0.42 * k * Math.sin(t * 0.7 + f.phase * 1.3), 0.32 * k * Math.cos(t * 0.9 + f.phase));
        o.quaternion.multiply(wobQ.setFromEuler(wob));
      }
      // debris: rest matrices, lifted off the floor and pushed away from the pointer
      const dirty = [false, false, false];
      for (let i = 0; i < debrisCount; i++) {
        const rest = debrisRest[i];
        const prev = debrisInfl[i];
        offset.setFromMatrixPosition(rest);
        const k = ease(prev, aim(offset), dt);
        debrisInfl[i] = k;
        if (!k && !prev) continue;
        const mesh = debrisMesh[i];
        dirty[mesh] = true;
        if (!k) {
          debrisMeshes[mesh].setMatrixAt(debrisSlot[i], rest);
          continue;
        }
        any = true;
        const ph = (i * 2.399) % 6.283;
        const bob = Math.sin(t * 1.9 + ph);
        wob.set(0.9 * k * Math.sin(t * 1.3 + ph), 1.1 * k * Math.sin(t * 0.8 + ph), 0.9 * k * Math.cos(t * 1.1 + ph));
        wobM.makeRotationFromQuaternion(wobQ.setFromEuler(wob));
        mtx.copy(rest).multiply(wobM);
        // each cube floats to its own height, so the cloud has depth instead of a flat lid
        const lift = (DEBRIS_LIFT * (0.6 + 0.8 * ((i * 0.618) % 1)) + debrisSize[i] * 2.5) * k * (1 + BOB * bob);
        mtx.elements[12] += (camRight.x * sx + camUp.x * sy) * DEBRIS_SPREAD * k;
        mtx.elements[13] += lift;
        mtx.elements[14] += (camRight.z * sx + camUp.z * sy) * DEBRIS_SPREAD * k;
        debrisMeshes[mesh].setMatrixAt(debrisSlot[i], mtx);
      }
      dirty.forEach((d, m) => d && (debrisMeshes[m].instanceMatrix.needsUpdate = true));
      // the ember core is a plain box: hide it while chunks float, so the gaps show the real
      // interior chunks instead of a flat glowing wall
      if (core && maxChunk > 0.04) core.visible = false;
      floating = any;
    };

    const render = (dt = 16) => {
      unfloat();
      apply(shown);
      place();
      floatStep(dt);
      grade.uniforms.uTime.value = (performance.now() / 1000) % 100;
      composer.render();
      const pct = Math.round(shown * 100);
      if (pct !== shownPct) opts.onProgress?.((shownPct = pct));
    };

    // phones redraw at most 30 times a second: the scroll itself stays at full speed (it runs
    // apart from the page's script), and the browser keeps half its time for everything else
    const MIN_FRAME_MS = hq ? 0 : 32;
    const tick = (now: number) => {
      if (MIN_FRAME_MS && now - last < MIN_FRAME_MS - 2) {
        raf = requestAnimationFrame(tick);
        return;
      }
      const dt = Math.min(64, now - last || 16);
      last = now;
      const e = 1 - Math.exp(-dt / SMOOTH_MS);
      shown += (target - shown) * e;
      if (Math.abs(target - shown) < 0.0004) shown = target;
      cx += (px - cx) * e * 0.6;
      cy += (py - cy) * e * 0.6;
      if (Math.abs(px - cx) < 0.001) cx = px;
      if (Math.abs(py - cy) < 0.001) cy = py;
      render(dt);
      // keep going while the pointer holds cubes afloat (they bob) or they are settling back
      raf = shown === target && cx === px && cy === py && !ptr.active && !floating ? 0 : requestAnimationFrame(tick);
    };
    const wake = () => {
      if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };

    // mouse hover, or a finger on touch screens (held, or dragged while scrolling)
    const onPointerFloat = (e: PointerEvent) => {
      if (reduced) return;
      const r = canvas.getBoundingClientRect();
      ptr.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      ptr.y = -(((e.clientY - r.top) / r.height) * 2 - 1);
      ptr.active = true;
      clearTimeout(releaseTimer);
      wake();
    };
    const release = () => {
      ptr.active = false;
      wake(); // settle back
    };
    const onPointerLeave = (e: PointerEvent) => {
      if (e.pointerType === "mouse") release();
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === "mouse") return;
      clearTimeout(releaseTimer);
      releaseTimer = window.setTimeout(release, TOUCH_HOLD_MS);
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
    // Compile every material's shaders before the first draw, without blocking: the driver
    // links them in the background (KHR_parallel_shader_compile). Drawing straight away made
    // the browser wait on each link in turn, freezing the page for about a second.
    // (compiled for the effects chain's off-screen buffer, where the scene is really drawn: a
    // program is built per target type, so compiling for the screen would miss them all)
    apply(shown);
    place();
    try {
      renderer.setRenderTarget(composer.readBuffer);
      await renderer.compileAsync(scene, camera);
    } catch {
      // older drivers: the first draw compiles them instead
    } finally {
      renderer.setRenderTarget(null);
    }
    render();
    if (new URLSearchParams(window.location.search).has("bench")) {
      // dev only: time GPU-synchronised renders across the build, ms per frame
      (window as unknown as { __blockupBench?: () => number }).__blockupBench = () => {
        const gl = renderer.getContext();
        const px = new Uint8Array(4);
        const t0 = performance.now();
        for (let i = 0; i < 40; i++) {
          shown = 0.35 + (i % 20) * 0.02;
          render();
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        }
        return (performance.now() - t0) / 40;
      };
    }
    opts.onStatus?.("ready");
    report(1);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onPointer, { passive: true });
    section.addEventListener("pointermove", onPointerFloat, { passive: true });
    section.addEventListener("pointerdown", onPointerFloat, { passive: true });
    section.addEventListener("pointerleave", onPointerLeave, { passive: true });
    section.addEventListener("pointerup", onPointerUp, { passive: true });
    section.addEventListener("pointercancel", onPointerUp, { passive: true });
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
      cubeGeo.dispose();
      debrisMeshes.forEach((im) => im.dispose());
      ownedTex.forEach((t) => t.dispose());
      section.removeEventListener("pointermove", onPointerFloat);
      section.removeEventListener("pointerdown", onPointerFloat);
      section.removeEventListener("pointerleave", onPointerLeave);
      section.removeEventListener("pointerup", onPointerUp);
      section.removeEventListener("pointercancel", onPointerUp);
      clearTimeout(releaseTimer);
      (floor.material as InstanceType<typeof THREE.Material>).dispose();
      envRT.dispose();
      draco.dispose();
      gtao?.dispose();
      bokeh?.dispose();
      rt.dispose();
      composer.dispose();
      renderer.dispose();
    };
    if (disposed) cleanup();
  })();

  return () => {
    disposed = true;
    cleanup();
  };
}

/** Stable 0..1 from a name, for per-object variation. */
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}
