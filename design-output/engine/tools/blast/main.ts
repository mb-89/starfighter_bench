// main.ts — the explosion workshop: set explosions off, slow them down, stop them, look round them, compare with today's.
import * as THREE from "three";
import { createPost } from "../../src/render/post.ts"; // first: it changes how three's materials encode colour
import { compute, createBlasts, chain, lasts, pieceAt, FULL, REDUCED, KINDS, type Blast, type Going, type Kind, type V3 } from "../../src/systems/blast/index.ts";
import { hot } from "../../src/systems/blast/stuff.ts";
import { loadFleet, type Fleet } from "../../src/systems/fleet/models.ts";
import { hullMaterial } from "../../src/systems/fleet/hull.ts";
import { studioEnv } from "../../src/forge/material.ts";
import { PLACES, TUBE, type Place, type PlaceId } from "./scenes.ts";
import { createNow } from "./now.ts";
import { rng } from "../../src/core/math.ts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T, canvas = $<HTMLCanvasElement>("c"), say = $("say");
const gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", preserveDrawingBuffer: true });
gl.autoClear = false; gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; gl.setClearColor(0, 1);
const post = createPost(gl); post.target.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
const cam = new THREE.PerspectiveCamera(50, 1, 0.5, 30000), backCam = cam;

interface Shot { b: Blast; born: number; seen: number /** hull it belongs to */ ; hull?: { kind: Kind; at: V3; turn: number } }
type Saved = { place: PlaceId; kind: Kind; which: string; quality: string; repeat: boolean; hull: boolean; k: Record<string, number>; speed: number };
let state: Saved = { place: "ground", kind: "fighter", which: "new", quality: matchMedia("(pointer: coarse)").matches ? "reduced" : "full", repeat: true, hull: true, k: { size: 1, fire: 1, soot: 1, shock: 1, last: 1, clear: 0 }, speed: 1 };
try { state = { ...state, ...JSON.parse(localStorage.getItem("blast") ?? "{}"), repeat: true }; } catch { /* none kept */ }
const save = () => { try { localStorage.setItem("blast", JSON.stringify(state)); } catch { /* no room */ } };

let table: Awaited<ReturnType<typeof compute>> | null = null, blasts: Awaited<ReturnType<typeof createBlasts>> | null = null, fleet: Fleet | null = null, place: Place, places: Partial<Record<PlaceId, Place>> = {};
let now = 0, playing = true, ids = 1, shots: Shot[] = [], last: { at: V3 | null; n: number } = { at: null, n: 1 }, fuse = 0.35, end = 1, first = 0;
const eye = { yaw: 0.5, pitch: 0.12, dist: 60, at: new THREE.Vector3() }, old = createNow(), env = studioEnv(gl, 0.6);
const lamps = Array.from({ length: 4 }, () => new THREE.PointLight(0xffffff, 0, 0, 1.6));
// broken plates: lit like everything else, glowing by their own heat
const shard = new THREE.IcosahedronGeometry(1, 0).toNonIndexed(); { const p = shard.getAttribute("position"); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, x * (1 + 0.5 * Math.sin(y * 5 + 1)), y * 0.28 * (1 + 0.6 * Math.sin(x * 4)), z * (0.75 + 0.3 * Math.sin(x * 6 + z * 3))); } shard.computeVertexNormals(); }
const MAXP = 900, glow = new THREE.InstancedBufferAttribute(new Float32Array(MAXP * 3), 3); shard.setAttribute("iGlow", glow);
const pmat = new THREE.MeshStandardMaterial({ color: 0x57534e, metalness: 0.45, roughness: 0.6, flatShading: true, side: THREE.DoubleSide }); pmat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 iGlow; varying vec3 vGlow;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvGlow = iGlow;"); s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vGlow;").replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += vGlow;"); };
const plates = new THREE.InstancedMesh(shard, pmat, MAXP); plates.frustumCulled = false; plates.castShadow = true;
const things = new THREE.Group(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), ax = new THREE.Vector3(), P = new THREE.Vector3(), Sc = new THREE.Vector3(), pt: V3 = [0, 0, 0];

const HULL: Partial<Record<Kind, string>> = { drone: "swarmer", fighter: "interceptor", gunship: "gunship", frigate: "frigate", carrier: "carrier" }, hullObj: Partial<Record<Kind, THREE.Object3D[]>> = {};
const rockGeo = new THREE.IcosahedronGeometry(3.4, 2); { const q = rockGeo.getAttribute("position"); for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), k = 0.85 + 0.2 * Math.sin(x * 1.3) * Math.sin(y * 1.1 + 2) + 0.12 * Math.sin(z * 2.1 + x); q.setXYZ(i, x * k, y * k * 0.8, z * k); } rockGeo.computeVertexNormals(); }
function hullOf(kind: Kind, i: number): THREE.Object3D | null {
  const list = (hullObj[kind] ??= []); if (list[i]) return list[i]; let o: THREE.Object3D | null = null;
  if (kind === "rock") o = new THREE.Mesh(rockGeo, new THREE.MeshStandardMaterial({ color: 0x7d7268, roughness: 1, flatShading: true }));
  else if (HULL[kind] && fleet) { const m = fleet[HULL[kind]!], mat = list[0] ? ((list[0].children[0] as THREE.Mesh).material as THREE.Material) : hullMaterial(kind === "carrier" ? { ...m.wear, panel: 38, windows: 5, edge: 1.2 } : m.wear), g = new THREE.Group(); for (const p of m.parts) { const q = new THREE.Mesh(p.geo, mat); q.castShadow = q.receiveShadow = true; g.add(q); } const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()); g.children.forEach((q) => q.position.sub(c)); g.scale.setScalar(m.scale); g.userData.low = (box.min.y - c.y) * m.scale; o = g; }
  if (o) { things.add(o); list[i] = o; } return o;
}
const wide = (k: Kind) => (k === "carrier" ? 4.2 : k === "flak" || k === "missile" ? 13 : 8.5);

function go(id: PlaceId) {
  state.place = id; if (place) place.scene.remove(old.group, plates, things, ...lamps); place = places[id] ??= PLACES[id](); place.scene.add(old.group, plates, things, ...lamps); place.scene.environment = env; place.scene.environmentIntensity = id === "space" ? 0.4 : id === "tunnel" ? 0.25 : 0.5;
  shots = []; last = { at: null, n: 1 }; frameUp(); again();
}
function sizeOf() { return KINDS[state.kind].R * state.k.size; }
const tubeEye = () => Math.max(34, Math.min(170, 28 + (sizeOf() / TUBE) ** 3 * 10)); // far enough back to see the fire come
function frameUp() {
  const R = sizeOf(), t = state.place === "tunnel"; eye.at.set(...place.home(R)); eye.dist = t ? tubeEye() : R * wide(state.kind) * (cam.aspect < 1 ? 1.35 : 1); eye.yaw = t ? 0.1 : 0.55; eye.pitch = t ? 0.03 : state.place === "ground" ? 0.13 : state.place === "planet" ? 0.02 : 0.15; if (state.place === "ground") eye.at.y = R * 0.9;
}
/** Set some off. at: where, or null for the usual place. */
function fire(at: V3 | null, n = 1) {
  const R = sizeOf(), home = place.home(R), dice = rng(ids * 77 + 1); last = { at, n }; const t0 = now + (state.hull && n === 1 ? fuse : 0.02); let dur = 0; first = t0; if (shots.length > 400) shots = shots.slice(-200);
  for (let i = 0; i < n; i++) {
    let p: V3 = at ? [...at] : [...home]; if (at && state.place === "ground") p[1] = Math.max(p[1], R * 0.35);
    if (n > 1) { const w = R * 1.4 * Math.sqrt(n), t = state.place === "tunnel"; p = t ? [(dice() - 0.5) * 12, (dice() - 0.5) * 12, (dice() - 0.5) * 20 * n] : [p[0] + (dice() - 0.5) * 2 * w, state.place === "ground" ? R * 0.35 : p[1] + (dice() - 0.5) * w, p[2] + (dice() - 0.5) * 2 * w]; }
    const id = ids++, turn = dice() * 0.8 + 0.9, wait = i * (n > 1 ? 0.09 : 0), dir: V3 = [Math.sin(turn), 0, Math.cos(turn)];
    chain(state.kind, id, p, place.at(p, R), state.k.size, dir).forEach(({ b, wait: w }, j, all) => {
      const f = state.k; b.fire *= f.fire; b.soot = Math.min(1.4, b.soot * f.soot); b.shock *= f.shock; b.clear = f.clear ?? 0; const L = lasts(b); if (f.last < 1) b.last = L * f.last; dur = Math.max(dur, wait + w + lasts(b));
      shots.push({ b, born: t0 + wait + w, seen: now, hull: j === all.length - 1 && n === 1 ? { kind: state.kind, at: p, turn } : undefined });
    });
  }
  end = dur;
}
const again = () => { ids += 1; shots = []; fire(last.at, last.n); playing = true; label(); };
const label = () => { $("play").textContent = playing ? "Stop" : "Go on"; };

function look() { const c = Math.cos(eye.pitch); cam.position.set(eye.at.x + Math.sin(eye.yaw) * c * eye.dist, eye.at.y + Math.sin(eye.pitch) * eye.dist, eye.at.z + Math.cos(eye.yaw) * c * eye.dist);
  if (state.place === "tunnel") { const r = Math.hypot(cam.position.x, cam.position.y); if (r > TUBE * 0.8) { const k = (TUBE * 0.8) / r; cam.position.x *= k; cam.position.y *= k; } } else cam.position.y = Math.max(cam.position.y, place.low); cam.lookAt(eye.at); cam.near = Math.max(0.4, eye.dist * 0.004); cam.far = Math.max(30000, eye.dist * 12); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); }

let scale = 1;
function resize(w = canvas.clientWidth, h = canvas.clientHeight, ratio = Math.min(devicePixelRatio, 2) * scale) { w = Math.max(16, w); h = Math.max(16, h); gl.setPixelRatio(ratio); gl.setSize(w, h, false); post.resize(gl.domElement.width, gl.domElement.height); cam.aspect = w / Math.max(1, h); cam.updateProjectionMatrix(); }
const show = { volume: true, bits: true, shock: true }; let quality = () => (state.quality === "full" ? FULL : REDUCED);
/** One picture at the time `now`: nothing else goes into it. */
function draw() {
  look(); place.update(cam); const both = state.which === "both", R = sizeOf(), side = P.set(1, 0, 0).applyQuaternion(cam.quaternion).multiplyScalar(both ? eye.dist * 0.24 * Math.min(1.5, cam.aspect) : 0).clone(); if (state.place === "tunnel" && both) side.multiplyScalar(0.5);
  $("names").hidden = !both;
  const list: Going[] = [], was: Parameters<typeof old.draw>[0] = [];
  for (const { b, born } of shots) { const t = now - born; if (t < 0) continue; if (state.which !== "now") list.push({ b: both ? { ...b, x: b.x - side.x, y: b.y - side.y, z: b.z - side.z } : b, t }); if (state.which !== "new" && t < 4) was.push({ id: b.id, x: b.x + side.x, y: b.y + side.y, z: b.z + side.z, R: b.R, t }); }
  old.draw(was, cam, (2 * Math.tan((cam.fov * Math.PI) / 360)) / gl.domElement.height);
  let n = 0; if (blasts) for (const g of list) { const life = lasts(g.b), air = g.b.in.air; for (const p of blasts.partsOf(g)) { if (n >= MAXP || g.t > Math.max(life, 6)) break; const off = both ? -1 : 0; pieceAt(p, g.b.in, g.t, pt); const down = p.floor !== undefined && pt[1] <= p.floor + 0.01, s = p.size * 0.55 * Math.min(1, Math.max(0, (Math.max(life, 6) - g.t) / 0.5)), spin = down ? 1 : g.t; ax.set(p.spin[0], p.spin[1], p.spin[2]).normalize(); M.compose(P.set(pt[0] + side.x * off * (blasts.partsOf(g) === g.parts ? 1 : 0), pt[1], pt[2]), Q.setFromAxisAngle(ax, p.seed + spin * 5), Sc.setScalar(s)); plates.setMatrixAt(n, M); const K = p.heat * Math.pow(1 + g.t * (air ? 2.2 : 0.5), -0.33), h = K > 760 ? hot(K) : [0, 0, 0]; glow.setXYZ(n, h[0] * 1.6, h[1] * 1.6, h[2] * 1.6); n++; } }
  plates.count = n; plates.instanceMatrix.needsUpdate = true; glow.needsUpdate = true; plates.visible = n > 0;
  for (const k of Object.keys(hullObj) as Kind[]) hullObj[k]!.forEach((o) => (o.visible = false));
  if (state.hull) for (const s of shots) if (s.hull && now >= s.seen - 0.001 && now < s.born + 0.03) for (const k of both ? [-1, 1] : [0]) { const o = hullOf(s.hull.kind, k < 0 ? 0 : k); if (!o) continue; o.visible = true; o.position.set(s.hull.at[0] + side.x * k, s.hull.at[1] + side.y * k, s.hull.at[2] + side.z * k); if (state.place === "ground") o.position.y = Math.max(o.position.y, -(o.userData.low ?? -2)); o.rotation.y = s.hull.turn; }
  const L = blasts ? blasts.lights(list) : []; lamps.forEach((l, i) => { const q = L[i]; l.intensity = 0; if (q) { l.position.set(q.x, q.y + (state.place === "ground" ? q.r * 0.03 : 0), q.z); l.color.setRGB(...q.c); l.intensity = q.g * Math.pow(q.r * 0.13, 1.6) * 5; l.distance = q.r * 4; } });
  gl.setRenderTarget(post.target); gl.clear(); if (place.back) { gl.render(place.back, backCam); gl.clearDepth(); } gl.render(place.scene, cam);
  if (blasts && list.length) blasts.draw(list, cam, post.target, place.sky, quality(), show);
  post.finish({ fade: 0, hurt: 0, ab: 0 });
}

// ── the clock ──
let before = performance.now(), avg = 16, shown = 0;
function frame(ts: number) {
  requestAnimationFrame(frame); if (measuring) return; const ms = Math.min(100, ts - before); before = ts; pad(ms / 1000);
  if (canvas.clientWidth !== seenW || canvas.clientHeight !== seenH) { seenW = canvas.clientWidth; seenH = canvas.clientHeight; resize(); }
  if (playing) { now += (ms / 1000) * state.speed; if (now - first > end + 0.4) { if (state.repeat) again(); else if (now - first > end + 1) { playing = false; label(); } } }
  draw(); avg += (ms - avg) * 0.05;
  const a = $<HTMLInputElement>("age"), t = now - first; if (document.activeElement !== a || playing) a.value = String(Math.max(0, Math.min(1, t / end))); $("sec").textContent = `${Math.max(0, t).toFixed(2)} s`;
  if (blasts && ts - shown > 500) { shown = ts; say.textContent = `${KINDS[state.kind].name}, ${place.name.toLowerCase()}. ${Math.round(1000 / avg)} pictures a second.`; }
}
let seenW = 0, seenH = 0, measuring = false;

// ── hands ──
const seg = (id: string, items: [string, string][], get: () => string, set: (v: string) => void) => { const e = $(id); if (items.length) e.replaceChildren(...items.map(([v, n]) => { const b = document.createElement("button"); b.dataset.v = v; b.textContent = n; return b; })); const mark = () => e.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === get()))); e.addEventListener("click", (x) => { const b = (x.target as HTMLElement).closest("button"); if (b) { set(b.dataset.v!); mark(); save(); } }); mark(); return mark; };
const KIND = Object.keys(KINDS) as Kind[], PLACE = Object.keys(PLACES) as PlaceId[], WHICH = ["new", "now", "both"];
const setKind = (k: Kind) => { state.kind = k; last = { at: null, n: 1 }; frameUp(); again(); };
const mPlace = seg("place", [["space", "Space"], ["planet", "Over a planet"], ["ground", "On the ground"], ["tunnel", "In a tunnel"]], () => state.place, (v) => go(v as PlaceId));
const mWhich = seg("which", [], () => state.which, (v) => { state.which = v; }), mKind = seg("kind", KIND.map((k) => [k, KINDS[k].name]), () => state.kind, (v) => setKind(v as Kind));
$("again").onclick = again; const toggle = () => { playing = !playing; state.repeat = false; $<HTMLInputElement>("repeat").checked = false; label(); }; $("play").onclick = toggle;
const step = (d: number) => { playing = false; state.repeat = false; $<HTMLInputElement>("repeat").checked = false; now = Math.max(first - 0.1, now + d / 60); label(); }; $("less").onclick = () => step(-1); $("more").onclick = () => step(1);
$<HTMLInputElement>("age").oninput = (e) => { playing = false; label(); now = first + +(e.target as HTMLInputElement).value * end; };
const sp = $<HTMLSelectElement>("speed"); sp.value = String(state.speed); sp.onchange = () => { state.speed = +sp.value; save(); };
const q0 = $<HTMLSelectElement>("quality"); q0.value = state.quality; q0.onchange = () => { state.quality = q0.value; save(); };
$("open").onclick = () => { const e = $("extra"); e.hidden = !e.hidden; $("open").setAttribute("aria-expanded", String(!e.hidden)); $("open").textContent = e.hidden ? "More" : "Less"; };
for (const k of ["size", "fire", "soot", "shock", "last", "clear"]) { const e = $<HTMLInputElement>(k), o = e.nextElementSibling as HTMLOutputElement, put = () => { o.textContent = `${Math.round(+e.value * 100)} %`; }; e.value = String(state.k[k] ?? (k === "clear" ? 0 : 1)); put(); e.oninput = put; e.onchange = () => { state.k[k] = +e.value; save(); if (k === "size") frameUp(); again(); }; }
for (const k of ["repeat", "hull"] as const) { const e = $<HTMLInputElement>(k); e.checked = state[k]; e.onchange = () => { state[k] = e.checked; save(); }; }
document.querySelectorAll<HTMLButtonElement>("[data-n]").forEach((b) => (b.onclick = () => { shots = []; ids++; eye.dist = sizeOf() * wide(state.kind) * (state.place === "tunnel" ? 1 : 2.1); if (state.place === "tunnel") eye.dist = 100; fire(null, +b.dataset.n!); playing = true; label(); })); $("clear").onclick = () => { shots = []; state.repeat = false; $<HTMLInputElement>("repeat").checked = false; };
// drag looks round, a tap sets one off, two fingers or the wheel go nearer
const touch = new Map<number, { x: number; y: number }>(); let moved = 0, spread = 0;
canvas.onpointerdown = (e) => { try { canvas.setPointerCapture(e.pointerId); } catch { /* gone already */ } touch.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (touch.size === 1) moved = 0; else { moved = 99; spread = 0; } };
canvas.onpointermove = (e) => { const p = touch.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy); if (touch.size === 1 && moved > 6) { eye.yaw -= dx * 0.006; eye.pitch = Math.max(-1.3, Math.min(1.45, eye.pitch + dy * 0.005)); } else if (touch.size === 2) { const [a, b] = [...touch.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (spread) zoom(spread / d); spread = d; } };
const zoom = (k: number) => { eye.dist = Math.max(sizeOf() * 0.8, Math.min(state.place === "tunnel" ? 250 : sizeOf() * 60, eye.dist * k)); };
canvas.onpointerup = canvas.onpointercancel = (e) => { touch.delete(e.pointerId); if (e.type === "pointerup" && moved <= 6) { const r = canvas.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), cam); state.repeat = false; $<HTMLInputElement>("repeat").checked = false; if (!playing) { playing = true; label(); } const p = place.pick(ray.ray, eye.at); if (state.hull) fire(p); else fire(p); } };
canvas.addEventListener("wheel", (e) => { e.preventDefault(); zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.002)); }, { passive: false });
addEventListener("keydown", (e) => { if ((e.target as HTMLElement).closest("select,input:not([type=range]):not([type=checkbox])")) return; const k = e.key.toLowerCase(); if (k === " ") { e.preventDefault(); again(); } else if (k === "p") toggle(); else if (k === ",") step(-1); else if (k === ".") step(1); });
// controller: left stick looks round, right stick nearer and farther, A again, B stop, X look, Y place, shoulders what explodes, cross: one picture
let held: boolean[] = [];
function pad(dt: number) {
  let g: Gamepad | null | undefined; try { g = [...navigator.getGamepads()].find((q) => q); } catch { return; } if (!g) return; const D = (v: number) => (Math.abs(v) < 0.15 ? 0 : v), b = g.buttons.map((q) => q.pressed), hit = (i: number) => b[i] && !held[i];
  eye.yaw -= D(g.axes[0] ?? 0) * dt * 2; eye.pitch = Math.max(-1.3, Math.min(1.45, eye.pitch + D(g.axes[1] ?? 0) * dt * 1.4)); const z = D(g.axes[3] ?? 0); if (z) zoom(Math.exp(z * dt * 1.6));
  const next = <T,>(a: readonly T[], v: T, d: number) => a[(a.indexOf(v) + d + a.length) % a.length];
  if (hit(0)) { state.repeat = false; $<HTMLInputElement>("repeat").checked = false; again(); } if (hit(1)) toggle(); if (hit(2)) { state.which = next(WHICH, state.which, 1); mWhich(); } if (hit(3)) { go(next(PLACE, state.place, 1)); mPlace(); } if (hit(4)) { setKind(next(KIND, state.kind, -1)); mKind(); } if (hit(5)) { setKind(next(KIND, state.kind, 1)); mKind(); } if (hit(14)) step(-1); if (hit(15)) step(1); held = b;
  if (!$("help").dataset.pad) { $("help").dataset.pad = "1"; $("help").textContent += " Controller: left stick looks round, right stick nearer and farther, lower button again, right button stop, left button New or Now, upper button place, shoulders what explodes, cross one picture."; }
}

// ── measuring: pictures drawn one after the other, each waited for, so that the screen's own rhythm does not count ──
async function measure(sizes = [0, 1, 10, 30], frames = 40) {
  measuring = true; const keep = { ...state, k: { ...state.k } }, was = { now, playing }, px = new Uint8Array(4), ctx = gl.getContext(), out: Record<string, unknown>[] = [], dist = eye.dist; say.textContent = "Measuring. The picture will jump about for a while.";
  const ext = ctx.getExtension("WEBGL_debug_renderer_info"), on = (g: string, which: string, n: number) => {
    state.quality = g; state.which = which; state.repeat = false; state.hull = false; shots = []; ids = 1000; now = 0; eye.dist = sizeOf() * wide(state.kind) * (n > 1 ? 2.1 : 1); if (state.place === "tunnel") eye.dist = n > 1 ? 100 : tubeEye(); if (n) fire(null, n);
    const ms: number[] = []; let cpu = 0; for (let i = -4; i < frames; i++) { now = first + ((i + 4) / (frames + 4)) * Math.min(end, 2.5); const t0 = performance.now(); draw(); const t1 = performance.now(); gl.setRenderTarget(null); ctx.readPixels(0, 0, 1, 1, ctx.RGBA, ctx.UNSIGNED_BYTE, px); const t2 = performance.now(); if (i >= 0) { ms.push(t2 - t0); cpu += t1 - t0; } }
    ms.sort((a, b) => a - b); return { quality: g, look: which, n, mean: ms.reduce((a, b) => a + b) / ms.length, worst: ms[Math.floor(ms.length * 0.95)], cpu: cpu / frames };
  };
  for (const n of sizes) for (const [g, w] of n ? [["full", "new"], ["reduced", "new"], ["full", "now"]] : [["full", "new"]]) { out.push(on(g, w, n)); await new Promise((r) => setTimeout(r)); }
  state = keep; eye.dist = dist; now = was.now; measuring = false; before = performance.now(); again();
  return { device: ext ? String(ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "unknown", size: `${gl.domElement.width} × ${gl.domElement.height}`, scene: `${KINDS[state.kind].name}, ${place.name.toLowerCase()}`, out };
}
$("measure").onclick = async () => { const r = await measure(), f = (v: number) => v.toFixed(1).padStart(7), p = $("result"); p.hidden = false; const nul = r.out[0] as { mean: number }; p.textContent = `${r.device}\n${r.size}, ${r.scene}\nMilliseconds a picture (60 a second needs under 16.7)\n\n${"".padEnd(26)}average  slowest  explosions alone\n` + r.out.map((q) => { const o = q as { n: number; look: string; quality: string; mean: number; worst: number }; return `${(o.n ? `${String(o.n).padStart(2)} ${o.look === "now" ? "as in the game now" : `new, ${o.quality}`}` : "the place, no explosion").padEnd(26)}${f(o.mean)}  ${f(o.worst)}  ${o.n ? f(Math.max(0, o.mean - nul.mean)) : ""}`; }).join("\n"); };

(window as unknown as { lab: unknown }).lab = { THREE, get table() { return table; }, use(T: NonNullable<typeof table>) { blasts = createBlasts(gl, T); }, get place() { return place; }, draw, get state() { return state; }, get ready() { return !!blasts && !!fleet; }, measure, show, count: () => blasts?.count, eye, resize, hold(on: boolean) { measuring = on; },
  shot(o: { place?: PlaceId; kind?: Kind; t: number; which?: string; quality?: string; eye?: Partial<{ yaw: number; pitch: number; dist: number }>; n?: number; hull?: boolean; id?: number }) { measuring = true; state.hull = o.hull ?? true; if (o.which) state.which = o.which; if (o.quality) state.quality = o.quality; if (o.kind) state.kind = o.kind; if (o.place && (o.place !== state.place || !place)) go(o.place); frameUp(); if (o.eye) { const { dist, ...e } = o.eye; Object.assign(eye, e); if (dist) eye.dist *= dist; } ids = o.id ?? 5; now = 0; shots = []; last = { at: null, n: 1 }; fire(null, o.n ?? 1); now = first + o.t; draw(); } };

resize(); go(state.place); seenW = canvas.clientWidth; seenH = canvas.clientHeight; requestAnimationFrame(frame);
const hulls = loadFleet(import.meta.env.DEV ? "./public/fleet/fleet.json" : "./hulls.json").then((f) => { fleet = f; }).catch(() => { fleet = {} as Fleet; });
compute((k) => { say.textContent = `Working out how fire and smoke move… ${Math.round(k * 90)} %`; }).then(async (T) => { blasts = createBlasts(gl, T); table = T; (window as unknown as { tableMs: number[] }).tableMs = T.ms; await hulls; again(); }).catch((e) => { say.textContent = `This browser cannot work out the fluid: ${e.message ?? e}`; });
