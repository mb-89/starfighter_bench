// The gallery: every example drawn from its spec, moving in real time.
// One WebGL context renders each view and copies it into that tile's canvas.

import { PlanetRenderer, orbitCamera } from "./renderer.js";
import { resolve, stateAt } from "./planet.js";
import { EXAMPLES } from "./examples.js";

const glc = document.createElement("canvas");
const gl = glc.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: false });
const R = new PlanetRenderer(gl);
const qs = new URLSearchParams(location.search);
const clock = { t: +(qs.get("t") ?? 30), speed: +(qs.get("speed") ?? 0.6), paused: qs.has("still") };

// spec as text: strip what the renderer adds, keep the owner's input readable
const SHOW = (s) => {
  const { name, note, view, ...rest } = s;
  return JSON.stringify(rest, null, 1).replace(/\n\s*/g, " ").replace(/\[ /g, "[").replace(/ \]/g, "]").replace(/\{ /g, "{").replace(/ \}/g, "}");
};

function build(spec) {
  const sys = resolve(spec);
  return { spec, sys, g: R.prepare(sys) };
}

function cameraFor(item, w, h, t) {
  const v = { ...item.sys.view, ...(item.drag || {}) };
  let yaw = v.yaw;
  if (v.follow) {
    const st = stateAt(item.sys, t);
    const p = st.pos[v.follow];
    v.target = [p[0], p[1], p[2]];
    yaw += Math.atan2(p[0], p[2]) * 180 / Math.PI;
  }
  const cam = orbitCamera({ ...v, yaw }, w / h);
  // the star stays put in the world when you drag the camera
  const base = orbitCamera({ ...item.sys.view, yaw: item.sys.view.yaw }, 1);
  cam.sun = base.sun;
  return cam;
}

function render(item, canvas, t) {
  const w = canvas.width, h = canvas.height;
  if (glc.width < w || glc.height < h) { glc.width = Math.max(glc.width, w); glc.height = Math.max(glc.height, h); }
  R.draw(item.g, [0, glc.height - h, w, h], t, cameraFor(item, w, h, t));
  const ctx = canvas.getContext("2d");
  ctx.drawImage(glc, 0, 0, w, h, 0, 0, w, h);
}

// ---------------------------------------------------------------- gallery
const grid = document.getElementById("grid");
const items = EXAMPLES.map((spec, i) => {
  const el = document.createElement("figure");
  el.className = "tile";
  el.innerHTML = `<canvas></canvas><figcaption><b>${spec.name}</b> <span>${spec.note}</span><code></code></figcaption>`;
  grid.appendChild(el);
  const item = { el, canvas: el.querySelector("canvas"), i, ...build(spec) };
  el.querySelector("code").textContent = SHOW(spec);
  el.querySelector("canvas").addEventListener("click", () => openFocus(item));
  return item;
});

function sizeCanvas(c, scale) {
  const r = c.getBoundingClientRect();
  const dpr = Math.min(devicePixelRatio || 1, 2) * scale;
  const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  return r;
}

// ---------------------------------------------------------------- focus view
const focus = document.getElementById("focus");
const fc = focus.querySelector("canvas");
const ta = focus.querySelector("textarea");
const err = focus.querySelector(".err");
let cur = null;
function openFocus(item) {
  cur = { ...item, drag: null };
  focus.hidden = false;
  focus.querySelector("h2").textContent = item.spec.name;
  focus.querySelector("p").textContent = item.spec.note;
  ta.value = JSON.stringify(item.spec, null, 2);
  err.textContent = "";
}
focus.querySelector(".close").onclick = () => { focus.hidden = true; cur = null; };
addEventListener("keydown", (e) => { if (e.key === "Escape") { focus.hidden = true; cur = null; } if (e.key === " " && e.target.tagName !== "TEXTAREA") { clock.paused = !clock.paused; e.preventDefault(); } });
// JSON first; a looser JS object literal where the page may evaluate code.
const readSpec = (t) => { try { return JSON.parse(t); } catch (e) { try { return new Function(`return (${t})`)(); } catch { throw e; } } };
let editT = 0;
ta.addEventListener("input", () => {
  clearTimeout(editT);
  editT = setTimeout(() => {
    try {
      const spec = readSpec(ta.value);
      const it = build(spec);
      cur = { ...cur, ...it, drag: cur.drag };
      err.textContent = "";
    } catch (e) { err.textContent = String(e.message || e).split("\n")[0]; }
  }, 350);
});
focus.querySelector(".seed").onclick = (e) => {
  try {
    const spec = readSpec(ta.value);
    spec.seed = (spec.seed || 0) + (e.shiftKey ? -1 : 1);
    ta.value = JSON.stringify(spec, null, 2);
    ta.dispatchEvent(new Event("input"));
  } catch {}
};
const sp = focus.querySelector(".speed");
const spv = focus.querySelector(".speedv");
sp.value = Math.log10(clock.speed);
const showSpeed = () => (spv.textContent = clock.speed < 1 ? `${(clock.speed * 60).toFixed(0)} min/s` : `${clock.speed.toFixed(1)} h/s`);
showSpeed();
sp.oninput = () => { clock.speed = Math.pow(10, +sp.value); showSpeed(); };
focus.querySelector(".pause").onclick = () => (clock.paused = !clock.paused);
let drag = null;
fc.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, v: { ...cur.sys.view, ...(cur.drag || {}) } }; fc.setPointerCapture(e.pointerId); });
fc.addEventListener("pointermove", (e) => {
  if (!drag || !cur) return;
  cur.drag = { ...(cur.drag || {}), yaw: drag.v.yaw - (e.clientX - drag.x) * 0.3, pitch: Math.max(-85, Math.min(85, drag.v.pitch + (e.clientY - drag.y) * 0.3)) };
});
fc.addEventListener("pointerup", () => (drag = null));
fc.addEventListener("wheel", (e) => {
  if (!cur) return;
  e.preventDefault();
  const v = { ...cur.sys.view, ...(cur.drag || {}) };
  const minD = v.follow ? cur.sys.moons[v.follow - 1].size * 1.02 : 1.02;
  cur.drag = { ...(cur.drag || {}), dist: Math.max(minD, minD + (v.dist - minD) * Math.exp(e.deltaY * 0.001)) };
}, { passive: false });

// ---------------------------------------------------------------- loop
let last = performance.now(), rr = 0, budget = 3;
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (!clock.paused) clock.t += dt * clock.speed;
  const t0 = performance.now();
  if (cur && !focus.hidden) {
    sizeCanvas(fc, 1);
    render(cur, fc, clock.t);
  } else {
    // a few tiles per frame, round robin, so a slow GPU still stays responsive
    const vis = items.filter((it) => { const r = it.canvas.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; });
    for (let k = 0; k < Math.min(budget, vis.length); k++) {
      const it = vis[(rr + k) % vis.length];
      sizeCanvas(it.canvas, 1);
      render(it, it.canvas, clock.t);
    }
    rr = (rr + budget) % Math.max(vis.length, 1);
    gl.finish();
    const ms = performance.now() - t0;
    budget = ms > 30 ? Math.max(1, budget - 1) : ms < 12 ? Math.min(vis.length || 1, budget + 1) : budget;
  }
  requestAnimationFrame(frame);
}
// for headless checks: render everything once at hour t
window.__planets = {
  items, clock, build,
  renderAll(t) { for (const it of items) { sizeCanvas(it.canvas, 1); render(it, it.canvas, t ?? clock.t); } gl.finish(); },
  renderOne(i, t) { render(items[i], items[i].canvas, t ?? clock.t); gl.finish(); },
  focus(i) { openFocus(items[i]); sizeCanvas(fc, 1); render(cur, fc, clock.t); gl.finish(); },
};
if (!qs.has("still")) requestAnimationFrame(frame);
