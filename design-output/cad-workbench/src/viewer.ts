// viewer.ts — draws a built model: parts as meshes with edge lines, moving
// parts on their joints, a 3D view to turn and flat views (side, top, front,
// back) to drag in. In the flat views the model's sketches (2D outlines) show
// with handles; dragging a part or a handle reports back, and main.ts turns
// that into numbers.

import * as THREE from "three";
import { createFlames, type Flames } from "./flames.ts";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { poseT, motionMatrix } from "./pipeline.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type ViewName = "3d" | "side" | "top" | "front" | "back";
export const VIEWS: { id: ViewName; label: string; key: string }[] = [
  { id: "3d", label: "3D", key: "1" }, { id: "side", label: "Side", key: "2" }, { id: "top", label: "Top", key: "3" },
  { id: "front", label: "Front", key: "4" }, { id: "back", label: "Back", key: "5" },
];
type Axis = "x" | "y" | "z";
export interface Hsl { h: number; s: number; l: number }

export interface Hooks {
  hover(partId: string | null, x: number, y: number): void;
  select(partId: string | null): void;
  /** A part dragged in a flat view: world delta, the point grabbed, done = released. */
  dragPart(partId: string, delta: THREE.Vector3, grab: THREE.Vector3, done: boolean): void;
  /** A sketch handle dragged: delta in the sketch's own (u, v). */
  dragHandle(sketchId: string, handle: number, du: number, dv: number, done: boolean): void;
  viewChanged(view: ViewName): void;
}

const FLAT: Record<Exclude<ViewName, "3d">, { dir: [number, number, number]; up: [number, number, number]; axes: [Axis, Axis] }> = {
  side: { dir: [-1, 0, 0], up: [0, 1, 0], axes: ["z", "y"] }, // from the left: nose to the left
  top: { dir: [0, 1, 0], up: [0, 0, -1], axes: ["x", "z"] }, // from above: nose up
  front: { dir: [0, 0, -1], up: [0, 1, 0], axes: ["x", "y"] }, // nose toward you
  back: { dir: [0, 0, 1], up: [0, 1, 0], axes: ["x", "y"] },
};
/** Sketch (u, v) → world, for a sketch drawn in `view` at depth `at`. */
function sketchToWorld(view: string, at: number, [u, v]: number[]): THREE.Vector3 {
  if (view === "side") return new THREE.Vector3(at, v, u);
  if (view === "top") return new THREE.Vector3(u, at, v);
  return new THREE.Vector3(u, v, at);
}

export function createViewer(host: HTMLElement, hooks: Hooks) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  host.appendChild(renderer.domElement);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "sk");
  host.appendChild(svg);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x15181c);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.7;
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(-30, 40, -20);
  scene.add(key, new THREE.HemisphereLight(0xcfd8e3, 0x2a2622, 0.5));

  const persp = new THREE.PerspectiveCamera(35, 1, 0.1, 2000);
  persp.position.set(-38, 22, -44);
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, -1000, 1000);
  const orbit = new OrbitControls(persp, renderer.domElement);
  orbit.enableDamping = true;
  orbit.dampingFactor = 0.12;

  const root = new THREE.Group();
  scene.add(root);
  const helpers = new THREE.Group(); // grid and the person for scale
  scene.add(helpers);

  let view: ViewName = "3d";
  let W = 1, H = 1;
  let flatZoom = 1, flatPan = new THREE.Vector2();
  const box = new THREE.Box3(new THREE.Vector3(-10, -3, -25), new THREE.Vector3(10, 5, 25));

  // ── parts ──
  const mats = new Map<string, THREE.MeshStandardMaterial>();
  const groups = new Map<string, THREE.Group>();
  const defs = new Map<string, any>();
  const edgeMats = { plain: new THREE.LineBasicMaterial({ color: 0x07090b, transparent: true, opacity: 0.55 }), sel: new THREE.LineBasicMaterial({ color: 0x7fd4ff }) };
  let sketches: any[] = [];
  let pose: Record<string, number> = {};
  let selected: string | null = null;
  const offsets = new Map<string, THREE.Vector3>(); // drag previews

  let flames: Flames | null = null;
  function material(finish: string) {
    let m = mats.get(finish);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
      mats.set(finish, m);
    }
    return m;
  }

  function setPalette(pal: Record<string, Hsl>) {
    const look: Record<string, [number, number]> = { paint: [0.15, 0.62], stripe: [0.15, 0.55], metal: [0.7, 0.42], dark: [0.3, 0.85], glass: [0.25, 0.2], glow: [0, 1], hot: [0.2, 0.8], heat: [0.4, 0.5], barrel: [0.7, 0.42], ready: [0.1, 0.5], charge: [0.3, 0.4], shield: [0.3, 0.4] };
    for (const [finish, c] of Object.entries(pal)) {
      const m = material(finish);
      m.color.setHSL(c.h, c.s, c.l);
      const [metal, rough] = look[finish] ?? [0.2, 0.6];
      m.metalness = metal;
      m.roughness = rough;
      m.emissive.setHSL(c.h, c.s, finish === "glow" ? c.l * 0.9 : finish === "hot" ? c.l * 0.35 : 0);
      if (finish === "barrel") { m.emissive.setHSL(0.045, 1, 0.5); m.emissiveIntensity = 1; } // cold it is bare metal
      if (finish === "heat" || finish === "ready" || finish === "charge" || finish === "shield") { m.color.setHSL(c.h, c.s * 0.2, 0.03); m.emissive.setHSL(c.h, c.s, c.l); m.emissiveIntensity = 1; }
    }
    applyPose();
  }

  function setModel(built: any) {
    for (const g of groups.values()) g.traverse((o: any) => o.geometry?.dispose?.());
    flames?.dispose();
    root.clear();
    groups.clear();
    defs.clear();
    offsets.clear();
    for (const p of built.parts) {
      const g = new THREE.Group();
      g.matrixAutoUpdate = false;
      g.userData.partId = p.id;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(p.mesh.position, 3));
      geo.setAttribute("normal", new THREE.BufferAttribute(p.mesh.normal, 3));
      geo.setIndex(new THREE.BufferAttribute(p.mesh.index, 1));
      const finishes: string[] = [];
      for (const gr of p.mesh.groups) {
        geo.addGroup(gr.start, gr.count, finishes.length);
        finishes.push(gr.finish);
      }
      // a glowing finish (driven by a pose) gets the part's own copy of its material
      const mesh = new THREE.Mesh(geo, finishes.map((f) => (p.glow && f === p.glow.finish ? Object.assign(material(f).clone(), { userData: { glow: true } }) : material(f))));
      mesh.userData.partId = p.id;
      const eg = new THREE.BufferGeometry();
      eg.setAttribute("position", new THREE.BufferAttribute(p.mesh.edges, 3));
      const lines = new THREE.LineSegments(eg, p.id === selected ? edgeMats.sel : edgeMats.plain);
      lines.userData.edges = true;
      g.add(mesh, lines);
      groups.set(p.id, g);
      defs.set(p.id, p);
    }
    for (const p of built.parts) (groups.get(p.parent) ?? root).add(groups.get(p.id)!);
    // the drives' flames, as the game draws them (poses "energy" and "boost" drive them here)
    flames = built.exhausts?.length ? createFlames(built.exhausts) : null;
    if (flames) { root.add(flames.root); flames.follow((id) => groups.get(id)); }
    sketches = built.sketches ?? [];
    applyPose();
    // frame: the model at rest
    root.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(root);
    if (!b.isEmpty() && (box.isEmpty() || b.min.distanceTo(box.min) + b.max.distanceTo(box.max) > 0.5)) {
      box.copy(b);
      placeHelpers();
    }
  }

  function applyPose(values?: Record<string, number>) {
    if (values) pose = values;
    for (const [id, g] of groups) {
      const m = new THREE.Matrix4().fromArray(motionMatrix(defs.get(id).motions, pose));
      const o = offsets.get(id);
      if (o) m.premultiply(new THREE.Matrix4().makeTranslation(o.x, o.y, o.z));
      g.matrix.copy(m);
      g.matrixWorldNeedsUpdate = true;
      const gl = defs.get(id).glow;
      if (gl) for (const c of g.children) if ((c as THREE.Mesh).isMesh) for (const mm of [(c as THREE.Mesh).material].flat() as THREE.MeshStandardMaterial[]) {
        if (!mm.userData.glow || !mats.has(gl.finish)) continue;
        mm.copy(mats.get(gl.finish)!);
        mm.userData.glow = true;
        mm.emissiveIntensity = 0.04 + 0.96 * poseT(gl, pose) ** 1.5;
      }
    }
  }

  function select(id: string | null) {
    selected = id;
    for (const [pid, g] of groups) for (const c of g.children) if ((c as any).userData.edges) (c as THREE.LineSegments).material = pid === id ? edgeMats.sel : edgeMats.plain;
  }

  // ── scale helpers ──
  function placeHelpers() {
    helpers.clear();
    const floor = box.min.y - 0.6;
    const size = Math.ceil(Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 10) * 10 + 20;
    const grid = new THREE.GridHelper(size, size / 2, 0x39424c, 0x252b31);
    grid.position.y = floor;
    helpers.add(grid);
    // a person, 1.8 m, beside the nose
    const pm = new THREE.MeshStandardMaterial({ color: 0xd9b25a, roughness: 0.7 });
    const person = new THREE.Group();
    const part = (w: number, h: number, d: number, y: number, x = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), pm); m.position.set(x, y, 0); person.add(m); };
    part(0.36, 0.85, 0.22, 0.43 + 0.0, 0); // legs
    part(0.46, 0.62, 0.26, 0.85 + 0.31); // body
    part(0.22, 0.24, 0.24, 1.47 + 0.12); // head
    person.position.set(box.max.x + 2, floor, box.min.z + 4);
    person.userData.person = true;
    helpers.add(person);
  }

  // ── cameras ──
  function resize() {
    W = host.clientWidth || 800;
    H = host.clientHeight || 600;
    renderer.setSize(W, H);
    persp.aspect = W / H;
    persp.updateProjectionMatrix();
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    fitFlat();
  }
  function fitFlat() {
    if (view === "3d") return;
    const f = FLAT[view];
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    const [a, b] = f.axes;
    const halfH = Math.max(s[b] / 2 * 1.25, (s[a] / 2 * 1.15) / (W / H), 2) / flatZoom;
    const ax = new THREE.Vector3(...f.dir);
    ortho.position.copy(c).addScaledVector(ax, 200);
    ortho.up.set(...f.up);
    ortho.lookAt(c);
    ortho.left = -halfH * (W / H) + flatPan.x; ortho.right = halfH * (W / H) + flatPan.x;
    ortho.top = halfH + flatPan.y; ortho.bottom = -halfH + flatPan.y;
    ortho.updateProjectionMatrix();
    ortho.updateMatrixWorld();
  }
  function setView(v: ViewName) {
    view = v;
    orbit.enabled = v === "3d";
    flatZoom = 1;
    flatPan.set(0, 0);
    fitFlat();
    hooks.viewChanged(v);
  }
  const cam = () => (view === "3d" ? persp : ortho);
  /** Metres per screen pixel in the flat views. */
  const mpp = () => (ortho.top - ortho.bottom) / H;

  // ── picking and dragging ──
  const ray = new THREE.Raycaster();
  function pick(ev: PointerEvent): { id: string; point: THREE.Vector3 } | null {
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1), cam());
    const hits = ray.intersectObjects([...groups.values()].flatMap((g) => g.children.filter((c) => (c as any).isMesh)), false);
    return hits.length ? { id: hits[0].object.userData.partId, point: hits[0].point } : null;
  }
  /** Screen pixels → world delta in the flat view's plane. */
  function screenDelta(dx: number, dy: number) {
    const f = FLAT[view as Exclude<ViewName, "3d">];
    const up = new THREE.Vector3(...f.up), back = new THREE.Vector3(...f.dir);
    const right = new THREE.Vector3().crossVectors(up, back); // camera right
    const k = mpp();
    return right.multiplyScalar(dx * k).addScaledVector(up, -dy * k);
  }

  let drag: null | { kind: "part" | "pan"; id?: string; grab?: THREE.Vector3; x0: number; y0: number; pan0?: THREE.Vector2; moved: boolean } = null;
  const el = renderer.domElement;
  el.addEventListener("pointerdown", (ev) => {
    const hit = pick(ev);
    if (view === "3d") { drag = { kind: "pan", x0: ev.clientX, y0: ev.clientY, moved: false, id: hit?.id }; return; }
    el.setPointerCapture(ev.pointerId);
    if (hit) drag = { kind: "part", id: hit.id, grab: hit.point, x0: ev.clientX, y0: ev.clientY, moved: false };
    else drag = { kind: "pan", x0: ev.clientX, y0: ev.clientY, pan0: flatPan.clone(), moved: false };
  });
  el.addEventListener("pointermove", (ev) => {
    if (!drag) {
      const hit = pick(ev);
      hooks.hover(hit?.id ?? null, ev.clientX, ev.clientY);
      el.style.cursor = hit && view !== "3d" && defs.get(hit.id)?.drag ? "grab" : "";
      return;
    }
    const dx = ev.clientX - drag.x0, dy = ev.clientY - drag.y0;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    if (view === "3d" || !drag.moved) return;
    hooks.hover(null, 0, 0);
    if (drag.kind === "pan" && drag.pan0) {
      const k = mpp();
      flatPan.set(drag.pan0.x - dx * k, drag.pan0.y + dy * k);
      fitFlat();
    } else if (drag.kind === "part" && drag.id) {
      const d = screenDelta(dx, dy);
      hooks.dragPart(drag.id, d, drag.grab!, false);
    }
  });
  el.addEventListener("pointerup", (ev) => {
    const d = drag;
    drag = null;
    if (!d) return;
    if (!d.moved) {
      const hit = pick(ev);
      hooks.select(hit?.id ?? null);
      return;
    }
    if (d.kind === "part" && d.id && view !== "3d") hooks.dragPart(d.id, screenDelta(ev.clientX - d.x0, ev.clientY - d.y0), d.grab!, true);
  });
  el.addEventListener("pointerleave", () => hooks.hover(null, 0, 0));
  el.addEventListener("wheel", (ev) => {
    if (view === "3d") return;
    ev.preventDefault();
    flatZoom = Math.min(20, Math.max(0.3, flatZoom * Math.exp(-ev.deltaY * 0.0015)));
    fitFlat();
  }, { passive: false });

  /** Show where a part would go while it is dragged (main.ts decides which axes move it). */
  function preview(id: string, o: { x: number; y: number; z: number } | null) {
    if (o) offsets.set(id, new THREE.Vector3(o.x, o.y, o.z)); else offsets.delete(id);
    applyPose();
  }

  // ── sketches (flat views) ──
  let hDrag: null | { sk: any; i: number; x0: number; y0: number } = null;
  function drawSketches() {
    if (view === "3d" || view === "back" || !showSketches) { if (lastSvg) svg.innerHTML = lastSvg = ""; return; }
    const c = cam();
    const toScreen = (p: THREE.Vector3) => { const v = p.clone().project(c); return [(v.x * 0.5 + 0.5) * W, (-v.y * 0.5 + 0.5) * H]; };
    let out = "";
    for (const sk of sketches) {
      if (sk.view !== view) continue;
      const pts = sk.pts.map((q: number[], i: number) => {
        let [u, v] = q;
        if (hDrag && hDrag.sk === sk && hDrag.i === i) { u += liveDU; v += liveDV; }
        return toScreen(sketchToWorld(sk.view, sk.at ?? 0, [u, v]));
      });
      const d = pts.map((p: number[], i: number) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("") + (sk.closed ? "Z" : "");
      out += `<path d="${d}" class="sk-line"/>`;
      const lp = pts[0];
      out += `<text x="${(lp[0] + 6).toFixed(0)}" y="${(lp[1] - 8).toFixed(0)}" class="sk-label">${esc(sk.label)}</text>`;
      sk.handles?.forEach((h: any, k: number) => {
        const p = pts[h.i];
        const tip = [h.u && `${h.u.id} ↔`, h.v && `${h.v.id} ↕`].filter(Boolean).join(", ");
        out += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="7" class="sk-h" data-sk="${esc(sk.id)}" data-h="${k}"><title>${esc(tip)}</title></circle>`;
      });
    }
    if (out !== lastSvg) svg.innerHTML = lastSvg = out; // only when something moved
  }
  let lastSvg = "";
  let liveDU = 0, liveDV = 0, showSketches = true;
  svg.addEventListener("pointerdown", (ev) => {
    const t = ev.target as SVGElement;
    if (!t.classList.contains("sk-h")) return;
    const sk = sketches.find((s) => s.id === t.dataset.sk);
    if (!sk) return;
    ev.stopPropagation();
    svg.setPointerCapture(ev.pointerId);
    hDrag = { sk, i: sk.handles[+t.dataset.h!].i, x0: ev.clientX, y0: ev.clientY };
    (hDrag as any).k = +t.dataset.h!;
  });
  const uvDelta = (sk: any, dx: number, dy: number) => {
    const d = screenDelta(dx, dy);
    if (sk.view === "side") return [d.z, d.y];
    if (sk.view === "top") return [d.x, d.z];
    return [d.x, d.y];
  };
  svg.addEventListener("pointermove", (ev) => {
    if (!hDrag) return;
    const h = hDrag.sk.handles[(hDrag as any).k];
    const [du, dv] = uvDelta(hDrag.sk, ev.clientX - hDrag.x0, ev.clientY - hDrag.y0);
    liveDU = h.u ? du : 0;
    liveDV = h.v ? dv : 0;
    hooks.dragHandle(hDrag.sk.id, (hDrag as any).k, liveDU, liveDV, false);
  });
  svg.addEventListener("pointerup", (ev) => {
    if (!hDrag) return;
    const h = hDrag.sk.handles[(hDrag as any).k];
    const [du, dv] = uvDelta(hDrag.sk, ev.clientX - hDrag.x0, ev.clientY - hDrag.y0);
    const sk = hDrag.sk, k = (hDrag as any).k;
    hDrag = null;
    liveDU = liveDV = 0;
    hooks.dragHandle(sk.id, k, h.u ? du : 0, h.v ? dv : 0, true);
  });

  // ── loop ──
  let edgesOn = true;
  function frame() {
    if (view === "3d") orbit.update();
    flames?.update({ t: performance.now() / 1000, throttle: 0.8 + 0.2 * (pose.boost ?? 0), burn: pose.boost ?? 0, energy: pose.energy ?? 0.6, open: (id) => pose[id] ?? 0 });
    renderer.render(scene, cam());
    drawSketches();
    requestAnimationFrame(frame);
  }
  addEventListener("resize", resize);
  new ResizeObserver(resize).observe(host);
  resize();
  requestAnimationFrame(frame);

  return {
    setModel, setPalette, applyPose, select, setView, preview,
    get view() { return view; },
    setEdges(on: boolean) { edgesOn = on; for (const g of groups.values()) for (const c of g.children) if ((c as any).userData.edges) c.visible = on; },
    get edges() { return edgesOn; },
    setSketches(on: boolean) { showSketches = on; },
    /** For checks: each glowing part's glow level and colours. */
    glows() {
      const out: any[] = [];
      for (const [id, g] of groups) if (defs.get(id).glow) for (const c of g.children) if ((c as THREE.Mesh).isMesh)
        for (const mm of [(c as THREE.Mesh).material].flat() as THREE.MeshStandardMaterial[]) if (mm.userData.glow) out.push({ id, level: +mm.emissiveIntensity.toFixed(2), emissive: mm.emissive.getHexString(), color: mm.color.getHexString() });
      return out;
    },
    get sketchesOn() { return showSketches; },
    /** Metres per pixel in a flat view (for the scale bar), or 0 in 3D. */
    scale: () => (view === "3d" ? 0 : mpp()),
    /** A PNG of what is on screen. */
    shot: () => new Promise<Blob | null>((ok) => { renderer.render(scene, cam()); renderer.domElement.toBlob(ok, "image/png"); }),
    camera: () => (view === "3d" ? { pos: persp.position.toArray().map((v) => +v.toFixed(2)), target: orbit.target.toArray().map((v) => +v.toFixed(2)) } : { zoom: +flatZoom.toFixed(2), pan: flatPan.toArray().map((v) => +v.toFixed(2)) }),
    setCamera(c: any) {
      if (c?.pos && c?.target) { persp.position.fromArray(c.pos); orbit.target.fromArray(c.target); orbit.update(); }
      if (c?.zoom) { flatZoom = c.zoom; flatPan.fromArray(c.pan ?? [0, 0]); fitFlat(); }
    },
  };
}

const esc = (s: string) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export type Viewer = ReturnType<typeof createViewer>;
