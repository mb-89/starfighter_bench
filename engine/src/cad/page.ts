// page.ts — the CAD test, opened with #cadtest. Loads real CAD (replicad on
// OpenCascade, WebAssembly) only here, never in the game. Checks, in order:
//   1. the CAD code loads from the CDN;
//   2. the 23 MB WebAssembly loads: from the CDN, or else from this artifact's own file;
//   3. the modelling steps (sketch, extrude, loft, cuts, fuse, chamfers, mesh, edge mask);
//   4. a ship file: export as JSON, upload to this artifact's assets, note it in db
//      doc ships/cadtest, fetch it back and draw it (the path "Load new model" will use).
// Every result goes into db doc cadtest/result, so Claude can read it.

import * as THREE from "three";
import { put, assets } from "../core/host.ts";
// @ts-expect-error plain JS module, shared with the Node test
import { runTest } from "./test.js";

const REPLICAD = "https://cdn.jsdelivr.net/npm/replicad@1.2.2/dist/replicad.js";
const OCJS = "https://cdn.jsdelivr.net/npm/replicad-opencascadejs@1.2.1/dist/replicad_single.js";
const WASM_CDN = "https://cdn.jsdelivr.net/npm/replicad-opencascadejs@1.2.1/dist/replicad_single.wasm";
const WASM_OWN = "./cad/replicad_single.wasm";

interface Row { name: string; ok: boolean; ms: number; error?: string; note?: string }

export async function runCadTest() {
  document.body.innerHTML = `
    <div id="ct" style="position:fixed;inset:0;display:grid;grid-template-columns:minmax(0,1fr) 420px;background:#111417;color:#e8edf2;font:14px/1.5 system-ui,sans-serif">
      <div id="ct-view" style="position:relative;min-height:0"></div>
      <div style="overflow:auto;padding:16px 18px;border-left:1px solid #262c33">
        <h1 style="font:600 20px/1.2 system-ui;margin:0 0 4px">CAD test</h1>
        <p style="margin:0 0 12px;color:#8d97a3">Real CAD (OpenCascade) in this artifact. Left: built here. Right: the same part exported, uploaded and loaded back.</p>
        <ol id="ct-log" style="margin:0;padding-left:20px"></ol>
        <p id="ct-sum" style="margin-top:14px;font-weight:600"></p>
        <p id="ct-db" style="color:#ffb4a8"></p>
      </div>
    </div>`;
  const logEl = document.getElementById("ct-log")!;
  let t: any = null;
  const rows: Row[] = [];
  const show = (r: Row) => {
    rows.push(r);
    save({ running: true }); // after every step, so a hang still leaves a trace
    const li = document.createElement("li");
    li.style.color = r.ok ? "#cfe9d6" : "#ffb4a8";
    li.textContent = `${r.ok ? "ok" : "FAILED"} · ${r.name} · ${r.ms} ms${r.note ? " · " + r.note : ""}${r.error ? " · " + r.error : ""}`;
    logEl.appendChild(li);
  };
  const timed = async <T,>(name: string, f: () => Promise<T>, note?: (v: T) => string): Promise<T | null> => {
    const t0 = performance.now();
    now(name);
    try {
      const v = await f();
      show({ name, ok: true, ms: Math.round(performance.now() - t0), note: note?.(v) });
      return v;
    } catch (e) {
      show({ name, ok: false, ms: Math.round(performance.now() - t0), error: String((e as Error)?.message ?? e).slice(0, 300) });
      return null;
    }
  };
  let busy = "";
  const now = (name: string) => {
    busy = name;
    document.getElementById("ct-sum")!.textContent = `Working: ${name} …`;
    save({ running: true });
  };
  let saving = Promise.resolve(false as unknown);
  const save = (extra: Record<string, unknown> = {}) =>
    (saving = saving.then(() => put("cadtest/result", { at: Date.now(), ua: navigator.userAgent, busy, rows, ...extra })).catch((e) => {
      document.getElementById("ct-db")!.textContent = `db write failed: ${String((e as Error)?.message ?? e)}`;
      return false;
    }));
  save({ running: true, started: true });

  // 1–2: load the CAD
  const R = await timed("load replicad (CAD code) from the CDN", () => import(/* @vite-ignore */ REPLICAD));
  const oc = await timed("load OpenCascade's JS loader from the CDN", () => import(/* @vite-ignore */ OCJS));
  let wasm: ArrayBuffer | null = await timed("fetch the 23 MB WebAssembly from the CDN", async () => {
    const r = await fetch(WASM_CDN);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.arrayBuffer();
  }, (b) => `${(b.byteLength / 1e6).toFixed(1)} MB`);
  if (!wasm) wasm = await timed("fetch the WebAssembly from this artifact's own file", async () => {
    const r = await fetch(WASM_OWN);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.arrayBuffer();
  }, (b) => `${(b.byteLength / 1e6).toFixed(1)} MB`);
  if (!R || !oc || !wasm) { done(false); return; }
  const bytes = wasm;
  const OC = await timed("start OpenCascade (compile the WebAssembly)", () => (oc as any).default({
    // hand the loader the bytes we fetched, so it never fetches on its own
    instantiateWasm(imports: WebAssembly.Imports, ok: (i: WebAssembly.Instance, m: WebAssembly.Module) => void) {
      WebAssembly.instantiate(bytes, imports).then((r) => ok(r.instance, r.module));
      return {};
    },
  }));
  if (!OC) { done(false); return; }
  (R as any).setOC(OC);

  // 3: model
  now("modelling steps");
  await new Promise((r) => setTimeout(r, 30));
  t = await runTest(R, () => {});
  for (const r of t.results) show(r);
  if (!t.mesh) { done(false); return; }

  // 4: a ship file through the assets store and back
  const file = { format: "sf-model", v: 1, name: "cadtest pod", at: Date.now(), parts: [part("pod", t.mesh, t.mask)] };
  const text = JSON.stringify(file);
  const A = await assets();
  let back: any = null;
  if (A) {
    const up: any = await timed("upload the ship file to this artifact's assets", () => A.upload(new Blob([text], { type: "application/json" })), () => `${(text.length / 1024).toFixed(0)} KB`);
    if (up) {
      await timed("note it in db doc ships/cadtest", () => put("ships/cadtest", { assetId: up.id, url: up.url, at: Date.now(), bytes: text.length }));
      back = await timed("fetch the ship file back and parse it", async () => (await fetch(up.url)).json());
    }
  } else show({ name: "assets store", ok: false, ms: 0, error: "not available here (only on claude.ai, for editors)" });

  drawScene(t, back);
  done(true);

  function done(ok: boolean) {
    busy = "";
    const bad = rows.filter((r) => !r.ok).length;
    document.getElementById("ct-sum")!.textContent = ok && !bad ? "All steps passed." : `${bad} step(s) failed.`;
    save({ running: false, stats: t?.stats ?? null });
  }
}

function b64(a: ArrayBufferView) {
  const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}
function unb64(s: string) {
  const bin = atob(s), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u.buffer;
}
function part(id: string, mesh: any, mask: Float32Array | null) {
  return {
    id,
    position: b64(new Float32Array(mesh.vertices)),
    normal: b64(new Float32Array(mesh.normals)),
    index: b64(new Uint32Array(mesh.triangles)),
    edge: mask ? b64(mask) : null,
  };
}
function geoOf(p: any) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(unb64(p.position)), 3));
  g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(unb64(p.normal)), 3));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(unb64(p.index)), 1));
  const e = p.edge ? new Float32Array(unb64(p.edge)) : null;
  const col = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < col.length / 3; i++) {
    const worn = e && e[i] < 0.08;
    col.set(worn ? [0.62, 0.61, 0.58] : [0.78, 0.74, 0.66], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

function drawScene(t: any, back: any) {
  const host = document.getElementById("ct-view")!;
  const gl = new THREE.WebGLRenderer({ antialias: true });
  gl.setPixelRatio(Math.min(devicePixelRatio, 2));
  host.appendChild(gl.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1b1e22);
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.2);
  sun.position.set(20, 30, -10);
  scene.add(sun, new THREE.HemisphereLight(0x9fb4d8, 0x202020, 0.8));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.1 });
  const local = part("pod", t.mesh, t.mask);
  const a = new THREE.Mesh(geoOf(local), mat);
  a.position.x = -4;
  scene.add(a);
  const lines = new THREE.BufferGeometry();
  lines.setAttribute("position", new THREE.Float32BufferAttribute(t.edges.lines, 3));
  const ln = new THREE.LineSegments(lines, new THREE.LineBasicMaterial({ color: 0x0d0f12 }));
  ln.position.x = -4;
  scene.add(ln);
  if (back?.parts?.[0]) {
    const b = new THREE.Mesh(geoOf(back.parts[0]), mat);
    b.position.x = 4;
    scene.add(b);
  }
  const cam = new THREE.PerspectiveCamera(35, 1, 0.1, 500);
  let yaw = -2.4;
  const size = () => {
    const w = host.clientWidth, h = host.clientHeight;
    gl.setSize(w, h);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  };
  size();
  addEventListener("resize", size);
  let drag: number | null = null;
  gl.domElement.addEventListener("pointerdown", (e) => (drag = e.clientX));
  addEventListener("pointerup", () => (drag = null));
  addEventListener("pointermove", (e) => { if (drag !== null) { yaw -= (e.clientX - drag) * 0.01; drag = e.clientX; } });
  (window as any).__cadtest = { draws: 0 };
  const loop = () => {
    cam.position.set(Math.sin(yaw) * 40, 16, Math.cos(yaw) * 40);
    cam.lookAt(0, 0, 0);
    gl.render(scene, cam);
    (window as any).__cadtest.draws++;
    requestAnimationFrame(loop);
  };
  loop();
}
