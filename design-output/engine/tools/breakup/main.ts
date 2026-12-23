// main.ts — the break-up demo: a page of its own, not part of the game. npm run breakup builds it into .cache/breakup.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { loadFleet, type FleetModel } from "../../src/systems/fleet/models.ts";
import { hullMaterial } from "../../src/systems/fleet/hull.ts";
import { studioEnv } from "../../src/forge/material.ts";
import { createPost } from "../../src/render/post.ts";
import { Lines, Sprites } from "../../src/systems/fx/batch.ts";
import { rng, clamp } from "../../src/core/math.ts";
import { lasts, plan, pose, type Notes, type Plan, type Q4, type V3, type Way } from "../../src/systems/wreck/motion.ts";
import { createWrecks, sparks, type Wreck } from "../../src/systems/wreck/wrecks.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T, canvas = $<HTMLCanvasElement>("view"), LEAD = 0.9, MAX = 20;
const gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" }), post = createPost(gl), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(38, 1, 0.2, 2000);
gl.shadowMap.enabled = true; gl.info.autoReset = false; scene.background = new THREE.Color(0x05070c); scene.environment = studioEnv(gl, 0.6); scene.environmentIntensity = 0.45;
const sun = new THREE.DirectionalLight(0xfff1dc, 2.8), back = new THREE.DirectionalLight(0x4c7cff, 0.5), flash = new THREE.PointLight(0xffc38a, 0, 60, 1.6); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); back.position.set(0.4, -1, -0.3); scene.add(sun, sun.target, back, new THREE.AmbientLight(0x8090b0, 0.35), flash);

const one = async (f: string) => Object.values(await loadFleet(`./data/${f}.json`))[0] as FleetModel, cells = createWrecks(await one("cells"), MAX, scene, true);
// each ship: whole, in pieces, how far it reaches (m), and how the twenty stand
const FLEET = { interceptor: 5.6, swarmer: 4.6, gunship: 34, frigate: 86, cruiser: 235, platform: 24, turret: 4.6, draftc: 2.4, heron: 2.4, bulwark2: 2.4 } as Record<string, number>;
const MINE = { draftc: 1, heron: 1, bulwark2: 1 };
async function load(id: string) { const torn = await one(`wrecks/${id}`), mine = id in MINE, whole = mine ? torn : await one(id), geo = whole.parts.length === 1 ? whole.parts[0].geo : mergeGeometries(whole.parts.map((p) => p.geo))!, ships = new THREE.InstancedMesh(geo, hullMaterial(whole.wear), MAX); /* yours are shown whole as their pieces, closed up */ ships.frustumCulled = false; ships.castShadow = ships.receiveShadow = true; scene.add(ships); return { ships, it: createWrecks(torn, MAX, scene, true), S: whole.scale, R: FLEET[id] }; }
type Kind = Awaited<ReturnType<typeof load>>; const loaded = new Map<string, Kind>(); let now: Kind; loaded.set("interceptor", (now = await load("interceptor")));
const lines = new Lines(4000), sprites = new Sprites(400); scene.add(lines.mesh, sprites.mesh);
const G = () => now.R / 5.6; // how much larger than a fighter

// what is shown
const st = { ship: "interceptor", way: "wing", seed: 1, many: 1, cut: "seams" as "seams" | "pattern", t: 0, run: true, slow: 1, yaw: -0.75, pitch: 0.28, far: 1, keep: false };
let wrecks: Wreck[] = [], length = 6; const SPEED = 60;
function deal() {
  const g = G(), S = now.S, N = (st.cut === "seams" ? now.it.notes : cells.notes) as Notes, r = rng(st.seed * 31 + 7); wrecks = [];
  for (let i = 0; i < st.many; i++) {
    const seed = st.seed * 100 + i, ways: Way[] = N.ways, way = ways.find((w) => w.id === st.way) ?? (st.way === "mix" ? ways[i % ways.length] : ways[0]);
    // it was rolling a little when it was hit, and the wreck keeps that
    const k = 1 / Math.sqrt(Math.max(1, g)), p = plan(N, way, seed, S, [0, 0, 0], [(r() - 0.5) * 0.3 * k * k, (r() - 0.5) * 0.3 * k * k, (r() - 0.5) * 1.2 * k * k]);
    const col = i % 5, row = Math.floor(i / 5), at = new THREE.Matrix4(); if (st.many > 1) at.makeTranslation(((col - 2) * 13 + (r() - 0.5) * 4) * g, ((row - 1.5) * 9.5 + (r() - 0.5) * 3) * g, (r() - 0.5) * 26 * g);
    wrecks.push({ plan: p, age: 0, at, seed });
  }
  length = Math.max(...wrecks.map((w) => lasts(w.plan))) + LEAD + 0.3; $<HTMLInputElement>("time").max = String(length);
}
const X: V3 = [0, 0, 0], Q: Q4 = [0, 0, 0, 1], v = new THREE.Vector3(), M = new THREE.Matrix4();
/** One picture, from st.t alone. */
function draw() {
  const age = st.t - LEAD, broken = age >= 0 && !st.keep, ships = now.ships, one = new THREE.Vector3(now.S, now.S, now.S);
  for (const q of loaded.values()) if (q !== now) { q.ships.visible = false; q.it.draw([], 0); }
  ships.count = broken ? 0 : wrecks.length; ships.visible = !broken; if (!broken) { wrecks.forEach((w, i) => { pose(w.plan, 0, age, X, Q); ships.setMatrixAt(i, M.compose(v.set(...before(w.plan, age).x), before(w.plan, age).q, one).premultiply(w.at)); }); ships.instanceMatrix.needsUpdate = true; }
  for (const w of wrecks) w.age = age; now.it.draw(broken && st.cut === "seams" ? wrecks : [], st.t); cells.draw(broken && st.cut === "pattern" ? wrecks : [], st.t);
  const g = G(), R = (st.many > 1 ? 30 : 5.6) * g, h = Math.max(1, 1.05 / cam.aspect), D = R * 2.35 * h * st.far * (st.many > 1 ? 1 : 1 + (0.16 * Math.max(0, age)) / Math.sqrt(Math.max(1, g))); cam.position.set(Math.sin(st.yaw) * Math.cos(st.pitch) * D, Math.sin(st.pitch) * D, -Math.cos(st.yaw) * Math.cos(st.pitch) * D); cam.near = D * 0.004; cam.far = D * 40; cam.updateProjectionMatrix(); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
  // the sparks, the flash of each break, and the dust that rushes by (you fly along beside it)
  lines.begin(2 * Math.tan((cam.fov * Math.PI) / 360) / canvas.height); sprites.begin(); flash.intensity = 0;
  const r0 = rng(99); for (let i = 0; i < 70; i++) { const L = 160 * g, x = (r0() - 0.5) * 120 * g, y = (r0() - 0.5) * 80 * g, z = ((r0() * L + st.t * SPEED) % L) - L / 2, far = Math.hypot(x, y) < 7 * g ? 0 : 0.4; lines.add(x, y, z - 0.9 * g, x, y, z + 0.9 * g, 0.02 * g, 0.02 * g, [0.6, 0.72, 1], far, far * 2.4); }
  // (a simulated explosion goes here: each break says where, when, how large, how strong and which way: `Break` in motion.ts)
  const size = (now.it.big as number), many = st.many > 1; sparks(age >= 0 ? wrecks : [], size, cam.position, lines, sprites, many);
  if (!many) for (const b of wrecks[0].plan.breaks) { const t = age - b.t; if (t >= 0 && t < 0.3) { flash.position.set(b.at[0] + b.v[0] * t, b.at[1] + b.v[1] * t, b.at[2] + b.v[2] * t).applyMatrix4(wrecks[0].at); flash.distance = 60 * g; flash.intensity = 150 * (b.push / 9) * g ** 1.6 * (1 - t / 0.3) ** 2; } }
  lines.end(); sprites.end();
  const r = (st.many > 1 ? 46 : 14) * g; sun.position.set(-0.6, 0.55, -0.45).multiplyScalar(r * 2); Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: r * 5 }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.normalBias = 0.03;
  gl.info.reset(); gl.setRenderTarget(post.target); gl.clear(); gl.render(scene, cam); const c = gl.info.render; count = { tris: c.triangles, calls: c.calls }; post.finish({ fade: 0, hurt: 0, ab: 0 });
}
let count = { tris: 0, calls: 0 }; const bq = new THREE.Quaternion();
/** The ship just before: the same motion, run back. */
function before(p: Plan, age: number) { const b = p.chain[0][0], l = Math.hypot(...b.w), q = bq; q.setFromAxisAngle(new THREE.Vector3(...b.w).divideScalar(l || 1), l * age); const m = new THREE.Vector3(...b.c).applyQuaternion(q); return { q, x: [b.x[0] + b.v[0] * age - m.x, b.x[1] + b.v[1] * age - m.y, b.x[2] + b.v[2] * age - m.z] as V3 }; }

function size() { const w = canvas.clientWidth, h = canvas.clientHeight, k = Math.min(devicePixelRatio, 2); gl.setSize(w, h, false); gl.setPixelRatio(k); gl.setSize(w, h, false); post.resize(Math.round(w * k), Math.round(h * k)); cam.aspect = w / h; cam.updateProjectionMatrix(); }
new ResizeObserver(() => { size(); draw(); }).observe(canvas);

// ── the controls ──
const press = (sel: string, on: (b: HTMLButtonElement) => boolean) => document.querySelectorAll<HTMLButtonElement>(sel).forEach((b) => b.setAttribute("aria-pressed", String(on(b))));
function show() { press("[data-way]", (b) => b.dataset.way === st.way); press("[data-many]", (b) => +b.dataset.many! === st.many); press("[data-cut]", (b) => b.dataset.cut === st.cut); press("[data-slow]", (b) => +b.dataset.slow! === st.slow); press("[data-ship]", (b) => b.dataset.ship === st.ship); document.querySelectorAll<HTMLButtonElement>("[data-way]").forEach((b) => { const w = (now.it.notes as Notes).ways.find((q) => q.id === b.dataset.way); if (w) b.textContent = w.label; }); document.querySelectorAll<HTMLButtonElement>("[data-cut]").forEach((b) => (b.disabled = st.ship !== "interceptor")); $("play").textContent = st.run ? "Pause" : "Play"; $("seed").textContent = `Other pieces (${st.seed})`; $<HTMLInputElement>("time").value = String(st.t); }
async function choose(id: string) { let k = loaded.get(id); if (!k) { $("wait").hidden = false; k = await load(id); loaded.set(id, k); $("wait").hidden = true; } now = k; st.ship = id; st.cut = "seams"; st.far = 1; again(); }
document.querySelectorAll<HTMLButtonElement>("[data-ship]").forEach((b) => (b.onclick = () => void choose(b.dataset.ship!)));
const again = () => { st.t = 0; st.run = true; deal(); show(); };
document.querySelectorAll<HTMLButtonElement>("[data-way]").forEach((b) => (b.onclick = () => { st.way = b.dataset.way!; if (st.way !== "burst") st.cut = "seams"; again(); }));
document.querySelectorAll<HTMLButtonElement>("[data-many]").forEach((b) => (b.onclick = () => { st.many = +b.dataset.many!; again(); }));
document.querySelectorAll<HTMLButtonElement>("[data-cut]").forEach((b) => (b.onclick = () => { st.cut = b.dataset.cut as "seams"; if (st.cut === "pattern") st.way = "burst"; again(); }));
document.querySelectorAll<HTMLButtonElement>("[data-slow]").forEach((b) => (b.onclick = () => { st.slow = +b.dataset.slow!; show(); }));
$("play").onclick = () => { st.run = !st.run; show(); }; $("seed").onclick = () => { st.seed = (st.seed % 99) + 1; again(); };
$<HTMLInputElement>("time").oninput = (e) => { st.run = false; st.t = +(e.target as HTMLInputElement).value; show(); };
const held = new Map<number, [number, number]>(); let gap = 0;
canvas.onpointerdown = (e) => { canvas.setPointerCapture(e.pointerId); held.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; };
canvas.onpointerup = canvas.onpointercancel = (e) => { held.delete(e.pointerId); gap = 0; };
canvas.onpointermove = (e) => { const p = held.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; held.set(e.pointerId, [e.clientX, e.clientY]); if (held.size === 2) { const [a, b] = [...held.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) st.far = clamp((st.far * gap) / g, 0.35, 2); gap = g; return; } st.yaw += dx * 0.008; st.pitch = clamp(st.pitch + dy * 0.008, -1.4, 1.4); };
canvas.addEventListener("wheel", (e) => { e.preventDefault(); st.far = clamp(st.far * Math.exp(e.deltaY * 0.001), 0.35, 2); }, { passive: false });

/** Milliseconds a picture takes, everything drawn to the end (one pixel is read back): the middle of n. */
const pixel = new Uint8Array(4); function cost(n = 24) { const g = gl.getContext(), a: number[] = [], own: number[] = []; for (let i = 0; i < n; i++) { const t0 = performance.now(); draw(); own.push(performance.now() - t0); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, pixel); a.push(performance.now() - t0); } const m = (q: number[]) => +q.sort((x, y) => x - y)[Math.floor(q.length / 2)].toFixed(2); return { ms: m(a), js: m(own), ...count }; }
/** Whole ships and wrecks, one and twenty, at the moment with most to draw. */
async function measure(n = 24) {
  const keep = { ...st }, out: Record<string, ReturnType<typeof cost>> = {}; st.run = false;
  for (const [name, many, t, cut] of [["1 whole ship", 1, 0.1, "seams"], ["1 wreck", 1, LEAD + 1, "seams"], ["20 whole ships", 20, 0.1, "seams"], ["20 wrecks", 20, LEAD + 1, "seams"], ["20 wrecks, random cells", 20, LEAD + 1, "pattern"]] as const) { st.many = many; st.way = "burst"; st.cut = cut; deal(); st.t = t; draw(); draw(); await new Promise((r) => setTimeout(r, 30)); out[name] = cost(n); }
  Object.assign(st, keep); deal(); show(); return out;
}
$("measure").onclick = async () => { $("result").textContent = "Measuring …"; await new Promise((r) => setTimeout(r, 60)); const m = await measure(), T = $<HTMLTableElement>("table"); T.hidden = false; $("result").textContent = "Milliseconds for one picture on this device. 60 pictures a second leave 16.7."; T.tBodies[0].replaceChildren(...Object.entries(m).map(([k, c]) => { const r = document.createElement("tr"); for (const x of [k, c.ms.toFixed(1), c.tris.toLocaleString("en"), String(c.calls)]) { const d = document.createElement("td"); d.textContent = x; r.append(d); } return r; })); };

deal(); show(); size(); gl.compile(scene, cam);
let last = performance.now();
const quiet = matchMedia("(prefers-reduced-motion: reduce)").matches; if (quiet) { st.run = false; st.t = LEAD + 0.8; show(); }
function tick(now: number) { const dt = Math.min(0.05, (now - last) / 1000); last = now; if (st.run) { st.t += dt * st.slow; if (st.t > length) st.t = 0; $<HTMLInputElement>("time").value = String(st.t); } if (!hold) draw(); requestAnimationFrame(tick); }
let hold = false; requestAnimationFrame(tick); $("wait").hidden = true;
Object.assign(window, { demo: { st, choose, deal, draw, measure, plans: () => wrecks.map((w) => w.plan), hold: (b: boolean) => (hold = b), set: (o: Partial<typeof st>) => { Object.assign(st, o); deal(); draw(); show(); }, ready: true } });
