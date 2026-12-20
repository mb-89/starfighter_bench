// garage.ts — the forge's design tool: look at a ship, change its numbers,
// move its parts by hand, and leave a record Claude can read.
//
//   - 3/4 view: drag to orbit, wheel to zoom.
//   - Front / Side / Top / Back: orthographic blueprints with a metre scale.
//     Drag a part there to move it: the drag changes the part's sliders.
//   - Hover a part: its name and the sliders that shape it. Click: select it.
//   - Every change (slider or drag) goes into a short log, db doc garage/log;
//     where you are goes to state/current. Keep (in the panel) writes params/defaults.

import * as THREE from "three";
import * as params from "../core/params.ts";
import { put } from "../core/host.ts";
import { buildModel, type Model, type PartDef, type Handle } from "./model.ts";
import { wearU, studioEnv } from "./material.ts";
import { Builder, chamferRect } from "./kernel.ts";
import { design, poseFromParams, POSE_IDS, PAINT_IDS, DESIGN_LEN } from "../systems/ship/draftA.ts";
import { SUN_DIR } from "../systems/sky/index.ts";

export type GarageView = "34" | "front" | "side" | "top" | "back";
export const GARAGE_VIEWS: GarageView[] = ["34", "front", "side", "top", "back"];
const VIEW_LABEL: Record<GarageView, string> = { "34": "3/4", front: "Front", side: "Side", top: "Top", back: "Back" };

interface LogEntry { at: number; id: string; label: string; from: number; to: number; via: "slider" | "drag" }

export interface Garage {
  readonly isOpen: boolean;
  open(): void;
  close(): void;
  view(v: GarageView): void;
  canvas: HTMLCanvasElement;
  readonly draws: number;
  state(): Record<string, unknown>;
}

export function createGarage(host: HTMLElement, onExit: () => void, say: (s: string) => void): Garage {
  // ── DOM ──
  const wrap = document.createElement("div");
  wrap.id = "garage";
  wrap.hidden = true;
  wrap.innerHTML = `
    <div class="gr-bar">
      ${GARAGE_VIEWS.map((v) => `<button data-v="${v}">${VIEW_LABEL[v]}</button>`).join("")}
      <span class="gr-sep"></span>
      <button data-g="light" title="Studio light or the training ground's sun">Light: studio</button>
      <button data-g="person" title="A 1.8 m person for scale">Person</button>
      <button data-g="exit" title="Back to flight (Esc)">Fly</button>
    </div>
    <div class="gr-tip" hidden></div>
    <div class="gr-scale"><i></i><span></span></div>
    <div class="gr-help">3/4: drag to orbit · Front/Side/Top/Back: drag a part to move it · wheel zooms · click selects</div>`;
  host.appendChild(wrap);
  const tip = wrap.querySelector(".gr-tip") as HTMLElement;
  const scaleEl = wrap.querySelector(".gr-scale") as HTMLElement;

  const gl = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  gl.setPixelRatio(Math.min(devicePixelRatio, 2));
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFSoftShadowMap;
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = 1.05;
  wrap.prepend(gl.domElement);

  // ── scene ──
  const scene = new THREE.Scene();
  const studio = studioEnv(gl);
  const studioBg = new THREE.Color(0x1b1e22);
  scene.background = studioBg;
  scene.environment = studio;
  const key = new THREE.DirectionalLight(0xfff1dc, 2.4);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.04;
  const fill = new THREE.DirectionalLight(0x9fb4d8, 0.5);
  const amb = new THREE.AmbientLight(0x8090a0, 0.25);
  scene.add(key, key.target, fill, amb);
  const grid = new THREE.GridHelper(200, 200, 0x3a4048, 0x2a2f35);
  (grid.material as THREE.Material).transparent = true;
  (grid.material as THREE.Material).opacity = 0.6;
  scene.add(grid);
  const grid10 = new THREE.GridHelper(200, 20, 0x56606c, 0x56606c);
  scene.add(grid10);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ opacity: 0.35 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const person = makePerson();
  scene.add(person);
  const selBox = new THREE.BoxHelper(new THREE.Object3D(), 0x7fd4ff);
  selBox.visible = false;
  scene.add(selBox);

  let model: Model | null = null;
  let scale = 1;
  const bbox = new THREE.Box3();
  function rebuild() {
    if (model) { scene.remove(model.root); model.dispose(); }
    model = buildModel(design());
    scale = params.get("a.len") / DESIGN_LEN;
    model.root.scale.setScalar(scale);
    for (const m of model.meshes) { m.castShadow = true; m.receiveShadow = true; }
    model.pose(poseFromParams());
    scene.add(model.root);
    measure();
    if (selected) {
      const g = model.root.getObjectByName(selected.id);
      if (g) selBox.setFromObject(g);
      else { selected = null; selBox.visible = false; }
    }
  }
  function measure() {
    model!.root.updateMatrixWorld(true);
    bbox.setFromObject(model!.root);
    const y0 = bbox.min.y - 1.2;
    grid.position.y = grid10.position.y = floor.position.y = y0 + 0.001;
    person.position.set(bbox.min.x - 3, y0, bbox.min.z + 4);
    const r = bbox.getSize(new THREE.Vector3()).length();
    key.position.set(...SUN_DIR).multiplyScalar(r * 1.5);
    key.target.position.copy(bbox.getCenter(new THREE.Vector3()));
    fill.position.set(-0.6, 0.3, 0.8).multiplyScalar(r * 1.5);
    const cam = key.shadow.camera as THREE.OrthographicCamera;
    cam.left = cam.bottom = -r * 0.7;
    cam.right = cam.top = r * 0.7;
    cam.near = 0.1; cam.far = r * 4;
    cam.updateProjectionMatrix();
  }
  function paint() {
    wearU.uWear.value = params.get("a.wear");
    wearU.uDirt.value = params.get("a.dirt");
    wearU.uPanel.value = params.get("a.panel");
    wearU.uSeed.value = params.get("a.seed");
  }

  // ── cameras ──
  const persp = new THREE.PerspectiveCamera(35, 1, 0.5, 2000);
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 4000);
  let view: GarageView = "34";
  const orbit = { yaw: -2.35, pitch: 0.32, dist: 1, zoom: 1 };
  let W = 1, H = 1;
  function resize() {
    W = host.clientWidth || innerWidth;
    H = host.clientHeight || innerHeight;
    gl.setSize(W, H);
    persp.aspect = W / H;
    persp.updateProjectionMatrix();
  }
  resize();
  addEventListener("resize", resize);

  function camera(): THREE.Camera {
    const c = bbox.getCenter(new THREE.Vector3());
    const size = bbox.getSize(new THREE.Vector3());
    const r = size.length() * 0.5;
    if (view === "34") {
      const d = (r / Math.tan((persp.fov * Math.PI) / 360)) * 1.05 * orbit.zoom;
      persp.position.set(
        c.x + d * Math.cos(orbit.pitch) * Math.sin(orbit.yaw),
        c.y + d * Math.sin(orbit.pitch),
        c.z + d * Math.cos(orbit.pitch) * Math.cos(orbit.yaw));
      persp.lookAt(c);
      return persp;
    }
    const far = r * 4;
    const dir = { front: [0, 0, -1], back: [0, 0, 1], side: [1, 0, 0], top: [0, 1, 0] }[view];
    ortho.position.set(c.x + dir[0] * far, c.y + dir[1] * far, c.z + dir[2] * far);
    ortho.up.set(0, view === "top" ? 0 : 1, view === "top" ? -1 : 0);
    ortho.lookAt(c);
    // fit: the extent of the box across the screen, with a margin
    const across = view === "side" ? [size.z, size.y] : view === "top" ? [size.x, size.z] : [size.x, size.y];
    const half = Math.max(across[0] / 2 / (W / H), across[1] / 2) * 1.18 * orbit.zoom;
    ortho.left = -half * (W / H); ortho.right = half * (W / H);
    ortho.top = half; ortho.bottom = -half;
    ortho.near = 0.1; ortho.far = far * 2;
    ortho.updateProjectionMatrix();
    return ortho;
  }
  function metresPerPixel() {
    if (view === "34") return 0;
    return (ortho.top - ortho.bottom) / H;
  }
  function drawScale() {
    const mpp = metresPerPixel();
    if (!mpp) { scaleEl.hidden = true; return; }
    scaleEl.hidden = false;
    const target = 140 * mpp;
    const step = [1, 2, 5, 10, 20, 50, 100].find((s) => s >= target * 0.6) ?? 100;
    (scaleEl.querySelector("i") as HTMLElement).style.width = `${step / mpp}px`;
    (scaleEl.querySelector("span") as HTMLElement).textContent = `${step} m · ship ${(params.get("a.len")).toFixed(0)} m long`;
  }

  // ── picking, hover, drag ──
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let selected: PartDef | null = null;
  let drag: null | { part: PartDef; x0: number; y0: number; start: Record<string, number>; grab: THREE.Vector3; moved: boolean } = null;
  let orbiting: null | { x: number; y: number; yaw: number; pitch: number; moved: boolean } = null;
  let dragging = false;

  function pick(e: PointerEvent): { part: PartDef; point: THREE.Vector3 } | null {
    if (!model) return null;
    const r = gl.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera());
    const hit = ray.intersectObjects(model.meshes, false)[0];
    if (!hit) return null;
    return { part: hit.object.userData.part as PartDef, point: model.root.worldToLocal(hit.point.clone()) };
  }
  const describe = (p: PartDef) => {
    const ids = p.params ?? [];
    const vals = ids.map((id) => `${params.def(id)?.label ?? id} ${fmt(params.get(id))}${params.def(id)?.unit ? " " + params.def(id)!.unit : ""}`);
    const handles = Object.entries(p.drag ?? {}).map(([ax, h]) => `${ax} → ${params.def((h as Handle).id)?.label}`);
    return `<b>${p.label}</b> <code>${p.id}</code>${vals.length ? "<br>" + vals.join(" · ") : ""}${handles.length && view !== "34" ? `<br><small>drag: ${handles.join(" · ")}</small>` : ""}`;
  };

  const el = gl.domElement;
  el.addEventListener("pointerdown", (e) => {
    el.setPointerCapture(e.pointerId);
    const hit = view === "34" ? null : pick(e);
    if (hit && hit.part.drag) {
      const start: Record<string, number> = {};
      for (const h of Object.values(hit.part.drag)) start[(h as Handle).id] = params.get((h as Handle).id);
      drag = { part: hit.part, x0: e.clientX, y0: e.clientY, start, grab: hit.point, moved: false };
    } else {
      orbiting = { x: e.clientX, y: e.clientY, yaw: orbit.yaw, pitch: orbit.pitch, moved: false };
    }
  });
  el.addEventListener("pointermove", (e) => {
    if (drag) {
      const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      drag.moved = true;
      dragging = true;
      const cam = camera();
      const mpp = metresPerPixel();
      const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
      const d = right.multiplyScalar(dx * mpp).add(up.multiplyScalar(-dy * mpp)).divideScalar(scale);
      for (const [ax, h] of Object.entries(drag.part.drag!) as [("x" | "y" | "z"), Handle][]) {
        const amt = d[ax];
        if (Math.abs(amt) < 1e-6 && Math.abs(new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 2)[ax]) > 0.9) continue; // depth axis: no change
        const sideSign = h.side ? Math.sign(drag.grab[h.side]) || 1 : 1;
        const p = params.def(h.id);
        let v = drag.start[h.id] + amt * h.k * sideSign;
        if (p) v = +(Math.round(v / p.step) * p.step).toFixed(6);
        params.set(h.id, v);
      }
      tip.innerHTML = describe(drag.part);
      return;
    }
    if (orbiting) {
      const dx = e.clientX - orbiting.x, dy = e.clientY - orbiting.y;
      if (Math.hypot(dx, dy) > 4) orbiting.moved = true;
      if (orbiting.moved) {
        if (view !== "34") { view = "34"; drawBar(); }
        orbit.yaw = orbiting.yaw - dx * 0.008;
        orbit.pitch = Math.max(-1.4, Math.min(1.4, orbiting.pitch + dy * 0.006));
      }
      return;
    }
    const hit = pick(e);
    if (hit) {
      tip.hidden = false;
      tip.innerHTML = describe(hit.part);
      el.style.cursor = view !== "34" && hit.part.drag ? "grab" : "pointer";
    } else {
      tip.hidden = true;
      el.style.cursor = "";
    }
  });
  const up = (e: PointerEvent) => {
    const clicked = (drag && !drag.moved) || (orbiting && !orbiting.moved);
    drag = null; orbiting = null; dragging = false;
    if (clicked) {
      const hit = pick(e);
      selected = hit?.part ?? null;
      selBox.visible = !!selected;
      if (selected && model) {
        selBox.setFromObject(model.root.getObjectByName(selected.id)!);
        say(`selected ${selected.label}`);
      }
      report();
    }
  };
  el.addEventListener("pointerup", up);
  el.addEventListener("pointercancel", up);
  el.addEventListener("pointerleave", () => { if (!drag && !orbiting) tip.hidden = true; });
  el.addEventListener("wheel", (e) => {
    e.preventDefault();
    orbit.zoom = Math.max(0.15, Math.min(4, orbit.zoom * Math.exp(e.deltaY * 0.001)));
  }, { passive: false });

  // ── toolbar ──
  let lightMode: "studio" | "space" = "studio";
  function drawBar() {
    wrap.querySelectorAll<HTMLButtonElement>("[data-v]").forEach((b) => b.classList.toggle("on", b.dataset.v === view));
    (wrap.querySelector("[data-g=light]") as HTMLElement).textContent = `Light: ${lightMode}`;
    (wrap.querySelector("[data-g=person]") as HTMLElement).classList.toggle("on", person.visible);
  }
  wrap.querySelector(".gr-bar")!.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest("button") as HTMLButtonElement | null;
    if (!b) return;
    b.blur();
    if (b.dataset.v) setView(b.dataset.v as GarageView);
    else if (b.dataset.g === "exit") onExit();
    else if (b.dataset.g === "person") { person.visible = !person.visible; drawBar(); }
    else if (b.dataset.g === "light") {
      lightMode = lightMode === "studio" ? "space" : "studio";
      const space = lightMode === "space";
      scene.background = space ? new THREE.Color(0x000000) : studioBg;
      scene.environment = space ? null : studio;
      grid.visible = grid10.visible = floor.visible = !space;
      amb.intensity = space ? 0.12 : 0.25;
      fill.color.set(space ? 0x4c7cff : 0x9fb4d8);
      fill.position.set(0.4, -1, -0.3).multiplyScalar(100);
      key.intensity = space ? 2.8 : 2.4;
      drawBar();
      report();
    }
  });
  function setView(v: GarageView) {
    view = v;
    orbit.zoom = 1;
    drawBar();
    report();
  }

  // ── what the owner did: log + state, for Claude ──
  const log: LogEntry[] = [];
  let reportTimer = 0;
  params.onChange((id, from, to) => {
    if (!id || !id.startsWith("a.")) return;
    if (POSE_IDS.includes(id)) model?.pose(poseFromParams());
    else if (PAINT_IDS.includes(id)) paint();
    else needBuild = true;
    if (!isOpen || from === undefined || to === undefined) return;
    const last = log[log.length - 1];
    const via = dragging ? "drag" : "slider";
    if (last && last.id === id && last.via === via && Date.now() - last.at < 4000) { last.to = to; last.at = Date.now(); }
    else log.push({ at: Date.now(), id, label: params.def(id)?.label ?? id, from, to, via });
    while (log.length > 60) log.shift();
    report();
  });
  let needBuild = false;
  function state() {
    const ship = Object.fromEntries(Object.entries(params.summary()).filter(([k]) => k.startsWith("a.")));
    return {
      scene: "garage", design: "draft A", view, light: lightMode, selected: selected?.id ?? null,
      params: ship, triangles: model?.triangles ?? 0,
      ref: `garage · draft A · view ${VIEW_LABEL[view]}${selected ? ` · selected ${selected.id}` : ""}`,
      at: Date.now(),
    };
  }
  function report() {
    clearTimeout(reportTimer);
    reportTimer = window.setTimeout(() => {
      put("state/current", state()).catch(() => {});
      put("garage/log", { at: Date.now(), entries: log }).catch(() => {});
    }, 600);
  }

  // ── loop ──
  let isOpen = false, draws = 0;
  function frame() {
    if (!isOpen) return;
    if (needBuild) { needBuild = false; rebuild(); }
    paint();
    wearU.uGlow.value = 0.7 + params.get("a.pBoost") * 0.9;
    const cam = camera();
    if (selected && model) {
      const g = model.root.getObjectByName(selected.id);
      if (g) selBox.setFromObject(g);
    }
    drawScale();
    gl.render(scene, cam);
    draws++;
    requestAnimationFrame(frame);
  }

  paint();
  rebuild();
  drawBar();

  return {
    get isOpen() { return isOpen; },
    get draws() { return draws; },
    canvas: gl.domElement,
    open() {
      if (isOpen) return;
      isOpen = true;
      wrap.hidden = false;
      document.body.classList.add("garage");
      resize();
      report();
      requestAnimationFrame(frame);
    },
    close() {
      isOpen = false;
      wrap.hidden = true;
      document.body.classList.remove("garage");
    },
    view: setView,
    state,
  };
}

const fmt = (v: number) => (Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2)).replace(/\.?0+$/, "") || "0";

/** A 1.8 m person, blocky, for scale. */
function makePerson(): THREE.Object3D {
  const b = new Builder();
  const s = { color: [0.9, 0.45, 0.12] as [number, number, number], metal: 0, rough: 0.8 };
  const box = (w: number, h: number, d: number, y: number, x = 0) =>
    b.loft([chamferRect(-d / 2, y, w / 2, w / 2, h / 2, 0.03, x), chamferRect(d / 2, y, w / 2, w / 2, h / 2, 0.03, x)], () => s, { start: s, end: s });
  box(0.16, 0.86, 0.2, 0.43, -0.11); box(0.16, 0.86, 0.2, 0.43, 0.11); // legs
  box(0.44, 0.62, 0.24, 1.17); // torso
  box(0.11, 0.6, 0.14, 1.15, -0.29); box(0.11, 0.6, 0.14, 1.15, 0.29); // arms
  box(0.2, 0.24, 0.22, 1.66); // head
  const m = new THREE.Mesh(b.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, flatShading: true }));
  m.castShadow = true;
  return m;
}
