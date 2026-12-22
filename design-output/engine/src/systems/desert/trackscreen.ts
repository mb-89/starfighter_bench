// trackscreen.ts — the lit screens over the roads: at every fork what is practised there, in pictures of the stick and the buttons;
// before every bend its true shape and what it asks. One picture for all of them (a canvas), drawn again when other hands take over.
import * as THREE from "three";
import { type Ask, type Bend, bit, RIBBON, SPLITS, surface } from "../../sim/mission/track.ts";
import { ASK, DARK, GRAPHITE, HUE, K, type Kit, type Lamps, lamp, look, off, place, type St, STEEL } from "./trackkit.ts";

/** What stands on the buttons: the air brake, the brake, the stick (or its two keys, with a space between; nothing: two keys with arrows); round: a controller's button, else a key. */
export interface Labels { bank: string; brake: string; stick: string; round: boolean }
const W = 2048, H = 2048, css = (h: number) => "#" + h.toString(16).padStart(6, "0"), COL: Record<Ask, string> = { steer: css(HUE[1]), bank: css(HUE[2]), brake: css(HUE[3]), both: css(HUE[2]) }, WHITE = "#f2f7fa", RED = css(HUE[3]), AMB = css(HUE[2]);
type Rect = [number, number, number, number];
const FORK = (i: number): Rect => [(i % 2) * 1024, Math.floor(i / 2) * 512, 1024, 512], BEND = (i: number): Rect => [(i % 4) * 512, 1024 + Math.floor(i / 4) * 256, 512, 256];

export function* screens(of: (s: number) => Kit, L: Lamps): Generator<void, { meshes: THREE.Mesh[]; labels(l: Labels): void }> {
  const cv = typeof document === "undefined" ? null : document.createElement("canvas"), tex = cv ? new THREE.CanvasTexture(cv) : null; if (cv) { cv.width = W; cv.height = H; } if (tex) { tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; }
  const mat = new THREE.MeshBasicMaterial({ map: tex, fog: false }); mat.color.setScalar(1.35); const meshes: THREE.Mesh[] = [], bends: [Bend, Rect][] = [];
  let pos: number[] = [], uv: number[] = [];
  const put = (p: St, u0: number, u1: number, y0: number, y1: number, z: number, [x, y, w, h]: Rect) => { const a = off(p, u0, y0, z), b = off(p, u1, y0, z), c = off(p, u1, y1, z), d = off(p, u0, y1, z), U0 = (x + 1) / W, U1 = (x + w - 1) / W, V0 = 1 - (y + h - 1) / H, V1 = 1 - (y + 1) / H; pos.push(...a, ...b, ...c, ...a, ...c, ...d); uv.push(U0, V0, U1, V0, U1, V1, U0, V0, U1, V1, U0, V1); };
  const done = () => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(Array.from({ length: pos.length / 3 }, (_, i) => i)); g.computeBoundingSphere(); meshes.push(new THREE.Mesh(g, mat)); pos = []; uv = []; };
  /** A frame of steel over the road: two masts of two legs, a truss between them; only: one mast, on that side, where another road is on the other. */
  const frame = (k: Kit, p: St, a: number, b: number, y: number, h: number, only = 0) => {
    for (const [u, e] of [[a, -1], [b, 1]]) { if (only && e !== only) continue; const y1 = surface(p.b, e * p.b.w) - p.b.y; for (const z of [-1.4, 1.4]) k.beam(off(p, u + e * 1.5, y1 - 3, z * 1.7), off(p, u, y + h, z), 0.6, GRAPHITE, 4, 0.45); for (let i = 0; i < 4; i++) { const q = (t: number) => y1 - 2 + (y + h - y1) * t; k.beam(off(p, u + e, q(i / 4), i % 2 ? 1.8 : -1.8), off(p, u + e * 0.6, q((i + 1) / 4), i % 2 ? -1.6 : 1.6), 0.24, STEEL, 3); } k.beam(off(p, e * (p.b.w - 2), y1 - 2), off(p, u + e * 2, y1 - 2.4), 0.8, DARK); }
    for (const [v, z] of [[y - 0.9, 0.9], [y + h + 0.9, 0.9]]) k.beam(off(p, a, v, z), off(p, b, v, z), 0.5, STEEL);
  };
  const board = (k: Kit, p: St, u: number, w: number, y: number, h: number, hex: number, r: Rect) => { k.box(p, u - w / 2 - 0.6, u + w / 2 + 0.6, y - 0.6, y + h + 0.6, -0.9, 0.7, DARK, STEEL); const l = lamp(hex, 1.9); for (const [a, b, c, d] of [[-w / 2 - 0.5, w / 2 + 0.5, y - 0.5, y - 0.1], [-w / 2 - 0.5, w / 2 + 0.5, y + h + 0.1, y + h + 0.5], [-w / 2 - 0.5, -w / 2 - 0.1, y - 0.1, y + h + 0.1], [w / 2 + 0.1, w / 2 + 0.5, y - 0.1, y + h + 0.1]]) k.quad(off(p, u + a, c, -0.95), off(p, u + b, c, -0.95), off(p, u + b, d, -0.95), off(p, u + a, d, -0.95), l, [-p.f[0], 0, -p.f[2]]); put(p, u - w / 2, u + w / 2, y, y + h, -1, r); L.add(off(p, u, y - 2, -10), hex, 1.3, 60); };
  SPLITS.forEach((q, i) => {
    // over the fork: the practice road's own, and the main road's
    const p = place(q.at + 110), k = of(p.s); p.sun = p.sky = 0; k.sun = k.sky = 0; frame(k, p, -p.b.w - 19, p.b.w + 19, 16, 23); board(k, p, q.side * 25, 46, 16, 23, HUE[q.ribbon.id], FORK(i)); board(k, p, -q.side * 25, 46, 16, 23, HUE[0], FORK(3));
    k.ph = p.s; for (const e of [-1, 1]) k.box(p, e * (p.b.w + 18.2), e * (p.b.w + 18.6), 2, 38, -1.9, -1.6, look(e === q.side ? HUE[q.ribbon.id] : HUE[0], K.run, 2.2)); k.ph = 0; done();
  }); yield;
  for (const q of SPLITS) { let was = q.ribbon.id * RIBBON + q.nose - q.at + 30; for (const b of q.bends) { const s = Math.min(b.from - 60, Math.max(b === q.bends[0] ? was + 12 : was - 55, b.from - 170)), p = place(s), k = of(s), r = BEND(bends.length), y = 12 + Math.abs(Math.sin(p.b.bank)) * p.b.w * 0.6; p.sun = p.sky = 0; k.sun = k.sky = 0; const one = b === q.bends[0] ? q.side : 0; frame(k, p, one > 0 ? -6 : -p.b.w - 7.5, one < 0 ? 6 : p.b.w + 7.5, y, 10.5, one); board(k, p, one * 5, 21, y, 10.5, HUE[ASK[b.ask]], r); bends.push([b, r]); was = b.to; } done(); } yield;

  // ── the pictures ──
  const g = cv?.getContext("2d") ?? null;
  const line = (c: CanvasRenderingContext2D, pts: [number, number][], w: number, col: string | CanvasGradient, head: number) => { // an arrow along a path
    c.strokeStyle = c.fillStyle = col; c.lineWidth = w; c.lineJoin = "round"; c.lineCap = "butt"; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); const n = pts.length, [x, y] = pts[n - 1], [a, b] = pts[Math.max(0, n - 3)], d = Math.hypot(x - a, y - b) || 1, X = (x - a) / d, Y = (y - b) / d; c.beginPath(); c.moveTo(x + X * head, y + Y * head); c.lineTo(x - Y * head * 0.95 - X * 2, y + X * head * 0.95 - Y * 2); c.lineTo(x + Y * head * 0.95 - X * 2, y - X * head * 0.95 - Y * 2); c.fill(); };
  const text = (c: CanvasRenderingContext2D, t: string, x: number, y: number, size: number, col: string) => { c.fillStyle = col; c.textAlign = "center"; c.textBaseline = "middle"; const n = t.length > 2 ? 1.9 / t.length : 1; c.font = `800 ${size * Math.min(1, n)}px "Helvetica Neue", Arial, sans-serif`; c.fillText(t, x, y + size * 0.05); };
  const button = (c: CanvasRenderingContext2D, x: number, y: number, r: number, t: string, col: string, round: boolean) => { c.fillStyle = col; c.beginPath(); if (round) c.arc(x, y, r, 0, 7); else c.roundRect(x - r, y - r, 2 * r, 2 * r, r * 0.28); c.fill(); c.fillStyle = "#0a0f16"; c.beginPath(); if (round) c.arc(x, y, r * 0.84, 0, 7); else c.roundRect(x - r * 0.84, y - r * 0.9, r * 1.68, r * 1.6, r * 0.2); c.fill(); text(c, t, x, y - (round ? 0 : r * 0.1), r * (t.length > 1 ? 1 : 1.25), WHITE); };
  /** The stick, tipped to one side and the other; or its two keys. */
  const stick = (c: CanvasRenderingContext2D, x: number, y: number, r: number, l: Labels, col: string) => {
    const tri = (X: number, e: number, s: number) => { c.fillStyle = col; c.beginPath(); c.moveTo(X + e * s, y); c.lineTo(X - e * s * 0.35, y - s); c.lineTo(X - e * s * 0.35, y + s); c.fill(); }; const two = l.stick.split(" ");
    if (!l.round && !l.stick) { for (const e of [-1, 1]) { button(c, x + e * r * 0.88, y, r * 0.78, "", col, false); c.fillStyle = WHITE; c.beginPath(); c.moveTo(x + e * r * 1.26, y); c.lineTo(x + e * r * 0.62, y - r * 0.38); c.lineTo(x + e * r * 0.62, y + r * 0.38); c.fill(); } return; }
    if (!l.round && two.length > 1) { for (const e of [-1, 1]) { button(c, x + e * r * 0.72, y, r * 0.62, two[e < 0 ? 0 : 1], WHITE, false); tri(x + e * r * 1.62, e, r * 0.36); } return; }
    c.fillStyle = "#33414d"; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.strokeStyle = WHITE; c.lineWidth = r * 0.09; c.stroke(); for (const e of [-1, 1]) { c.globalAlpha = 0.38; c.fillStyle = WHITE; c.beginPath(); c.arc(x + e * r * 0.36, y, r * 0.56, 0, 7); c.fill(); c.globalAlpha = 1; tri(x + e * r * 1.36, e, r * 0.4); } c.fillStyle = WHITE; c.beginPath(); c.arc(x, y, r * 0.56, 0, 7); c.fill(); text(c, l.stick, x, y, r * 0.72, "#0a0f16");
  };
  const plus = (c: CanvasRenderingContext2D, x: number, y: number, r: number) => { c.fillStyle = WHITE; c.fillRect(x - r, y - r * 0.24, 2 * r, r * 0.48); c.fillRect(x - r * 0.24, y - r, r * 0.48, 2 * r); };
  const back = (c: CanvasRenderingContext2D, [x, y, w, h]: Rect, col: string) => { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y); const q = c.createLinearGradient(0, 0, 0, h); q.addColorStop(0, "#0a121b"); q.addColorStop(1, "#05080d"); c.fillStyle = q; c.fillRect(0, 0, w, h); c.globalAlpha = 0.13; c.fillStyle = col; c.fillRect(0, 0, w, h); c.globalAlpha = 1; };
  const labels = (l: Labels) => {
    const c = g; if (!c || !tex) return;
    SPLITS.forEach((q, i) => { const col = css(HUE[q.ribbon.id]); back(c, FORK(i), col); const e = q.side, ax = e < 0 ? 190 : 834, m = e < 0 ? 316 : 0, p: [number, number][] = [[ax - e * 70, 462]]; for (let t = 0; t <= 12; t++) { const a = (t / 12) * 1.15; p.push([ax - e * 70 + e * 190 * (1 - Math.cos(a)), 330 - 190 * Math.sin(a)]); } line(c, p, 62, WHITE, 88);
      if (q.ribbon.id === 1) stick(c, m + 350, 256, 170, l, col); else { stick(c, m + 164, 256, 84, l, WHITE); plus(c, m + 352, 256, 32); if (q.ribbon.id === 2) button(c, m + 530, 256, 132, l.bank, AMB, l.round); else { button(c, m + 505, 196, 116, l.brake, RED, l.round); button(c, m + 610, 400, 72, l.bank, AMB, l.round); } } c.restore(); });
    back(c, FORK(3), WHITE); line(c, [[512, 470], [512, 330], [512, 190]], 92, WHITE, 130); c.restore();
    for (const [b, r] of bends) {
      const col = COL[b.ask]; back(c, r, col); const o = bit(b.from), P: [number, number][] = []; for (let s = b.from - 110; s <= b.to + 45; s += 4) { const q = bit(s), x = q.x - o.x, z = q.z - o.z; P.push([x * o.fz - z * o.fx, x * o.fx + z * o.fz]); }
      const bend = P.slice(24), box = (T: [number, number][]) => [Math.min(...T.map((a) => a[0])), Math.max(...T.map((a) => a[0])), Math.min(...T.map((a) => a[1])), Math.max(...T.map((a) => a[1]))], [x0, x1, y0, y1] = box(bend), k = Math.min(1.25, 178 / (x1 - x0), 190 / (y1 - y0)), lead = Math.max(0, Math.min(24, Math.round((190 / k - (y1 - y0)) / 4))), T = P.slice(24 - lead), [a0, a1, b0, b1] = box(T), X = (p: [number, number]): [number, number] => [140 + (p[0] - (a0 + a1) / 2) * k, 130 - (p[1] - (b0 + b1) / 2) * k];
      let ink: string | CanvasGradient = col; if (b.ask === "both") { const q = c.createLinearGradient(0, 230, 0, 30); for (let i = 0; i < 6; i++) { q.addColorStop(i / 6, i % 2 ? RED : AMB); q.addColorStop((i + 0.999) / 6, i % 2 ? RED : AMB); } ink = q; }
      line(c, T.map(X), 25, ink, 30); const m = 385; if (b.ask === "steer") stick(c, m, 128, 62, l, col); else if (b.ask === "both") { button(c, m - 52, 128, 58, l.brake, RED, l.round); button(c, m + 74, 128, 52, l.bank, AMB, l.round); } else button(c, m, 128, 84, b.ask === "bank" ? l.bank : l.brake, col, l.round); c.restore();
    }
    tex.needsUpdate = true;
  };
  labels({ bank: "A", brake: "ZL", stick: "L", round: true }); yield;
  return { meshes, labels };
}
