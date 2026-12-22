// fx — shots, blasts, sparks, trails, the shield. Everything is a function of the mission's
// effect list and its age (seeded by the effect's id), so a paused or replayed frame shows
// exactly what was there.
import * as THREE from "three";
import type { View } from "../../render/view.ts";
import type { World } from "../../sim/world.ts";
import { drift } from "../../sim/mission/see.ts";
import { F, S, K, type Fx, type Mission } from "../../sim/mission/types.ts";
import { lerp, clamp, rng } from "../../core/math.ts";
import { atCarrier, rail, mapped, wreck } from "../../render/bend.ts";
import { ARENA, CLEAR, CORE, EXIT, MOUTH } from "../../sim/mission/level1.ts";
import { cadence } from "../../sim/mission/energy.ts";
import { createSheets } from "./sheets.ts";
import { fade } from "../air/haze.ts";
import { fires, leaver, LEAVING, onHalf } from "../level/fall.ts";
import { astern, muzzle } from "../../sim/mission/attitude.ts";
import { CRUISERS, CRUISER_DRIVES, onCruiser } from "../../sim/mission/fleet.ts";
import { barrage, flak, screen } from "./flak.ts";
import { Lines, Sprites, SP, type RGB } from "./batch.ts";

export const HUE: Record<string, RGB> = { drive: [0.25, 1, 0.5], shieldB: [0.2, 0.55, 1], shieldV: [0.66, 0.3, 1], weapon: [1, 0.24, 0.16] };
export const polHue = (p: number): RGB => (p === 1 ? HUE.shieldV : HUE.shieldB);
const AMBER: RGB = [1, 0.62, 0.18], FIRE: RGB = [1, 0.5, 0.16], WHITE: RGB = [1, 0.95, 0.85];

/** Ages as they are drawn: seconds since it happened. */
export interface Flash { x: number; y: number; z: number; g: number; c: RGB }

export interface FxSystem { group: THREE.Group; update(v: View, pix: number): void; flashes: Flash[] }

/** Just enough of a world to ask how the ship moves. */
const w0 = (m: Mission, v: View) => ({ m, ship: { vx: 0, vy: 0 }, speed: v.speed }) as unknown as World;

export function createFx(): FxSystem {
  const group = new THREE.Group(), lines = new Lines(4200), sprites = new Sprites(2400);
  group.add(lines.mesh, sprites.mesh);
  // broken plates, thrown out and spinning
  const shard = new THREE.BufferGeometry();
  { const v = [[-1, 0, -0.5], [0.9, 0.1, -0.7], [0.6, 0.05, 0.8], [-0.7, -0.1, 0.5], [0, 0.28, 0]], f = [[0, 4, 1], [1, 4, 2], [2, 4, 3], [3, 4, 0], [0, 1, 2], [0, 2, 3]]; shard.setAttribute("position", new THREE.Float32BufferAttribute(f.flatMap((t) => t.flatMap((i) => v[i])), 3)); shard.computeVertexNormals(); }
  const debris = new THREE.InstancedMesh(shard, new THREE.MeshStandardMaterial({ color: 0x6b625a, metalness: 0.55, roughness: 0.55, flatShading: true, side: THREE.DoubleSide }), 420);
  debris.frustumCulled = false; debris.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(debris);
  const dm = new THREE.Matrix4(), dq = new THREE.Quaternion(), dv = new THREE.Vector3(), ds = new THREE.Vector3(), ax = new THREE.Vector3();
  let nd = 0;

  // the shield: seen where it is hit, and as a fine lattice while it is in overload
  const shU = { uHit: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, -1)) }, uC: { value: new THREE.Color() }, uOn: { value: 0 }, uT: { value: 0 } };
  const shield = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({
    vertexShader: `varying vec3 vP, vN, vV; void main(){ vP = position; vec4 w = modelMatrix*vec4(position,1.); vN = normalize(mat3(modelMatrix)*normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vP, vN, vV; uniform vec4 uHit[4]; uniform vec3 uC; uniform float uOn, uT;
      float hexd(vec2 p){ p = abs(p); return max(dot(p, normalize(vec2(1., 1.7320508))), p.x); }
      float cells(vec2 uv){ vec2 r = vec2(1., 1.7320508), h = r*.5, a = mod(uv, r) - h, b = mod(uv - h, r) - h; vec2 g = dot(a,a) < dot(b,b) ? a : b; return .5 - hexd(g); }
      void main(){
        vec3 n = normalize(vP); vec2 uv = vec2(atan(n.x, n.z)*3.2, n.y*6.5); float c = cells(uv), w = fwidth(c);
        float line = 1. - smoothstep(.02, .02 + w*1.4, c), rim = pow(1. - abs(dot(normalize(vN), vV)), 3.);
        float g = uOn*(rim*.5 + line*.10*(.4 + rim*2.) );
        for (int i = 0; i < 4; i++) if (uHit[i].w >= 0.) { float a = uHit[i].w, d = distance(n, normalize(uHit[i].xyz)); float q = a*2.6, wave = 1. - smoothstep(.0, .22, abs(d - q)); g += (wave*(.35 + line*1.6) + (1. - smoothstep(0., .5, d))*(1. - a*2.)*step(a,.5)*1.2) * (1. - a) * .9; }
        if (g < .004) discard;
        gl_FragColor = vec4(uC*g*1.6, 0.);
      }`,
    uniforms: shU, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  }));
  shield.renderOrder = 21; shield.scale.set(1.62, 0.8, 2.1); group.add(shield);

  // the reactor's sheets of plasma
  const sheets = createSheets(); group.add(sheets.group);

  const flashes: Flash[] = [];

  /** A blast: flash, ring, balls of fire that turn to soot, sparks, plates. */
  function boom(f: Fx, t: number, z0: number, big: number) {
    const r = rng(f.id * 7 + 3), s = f.s * (big ? 2.3 : 1), life = big ? 2.6 : 1.15, x = f.x + f.vx * t * 0.7, y = f.y + f.vy * t * 0.7, z = z0 - f.vd * t;
    if (t < 0) return;
    if (t < 0.28) flashes.push({ x, y, z, g: (1 - t / 0.28) * s * 1.5, c: WHITE });
    if (t < 0.16) sprites.add(SP.flash, x, y, z, 15 * s, t / 0.16, r(), 0, [2.4, 1.9, 1.3]);
    if (t < 0.12) sprites.add(SP.glow, x, y, z, 11 * s, 0, 0, 0, [3, 2.2, 1.4], 1 - t / 0.12);
    if (t < 0.55) { const k = t / 0.55; sprites.add(SP.ring, x, y, z, (3 + 21 * (1 - (1 - k) ** 2.6)) * s, k, r(), r() * 6, [1.6, 0.85, 0.42], 1.5); }
    const n = big ? 17 : 8;
    for (let i = 0; i < n; i++) {
      const a = r() * 6.283, b = Math.acos(r() * 2 - 1), v = (3.4 + r() * 7) * s, t0 = i < 3 ? 0 : r() * (big ? 0.55 : 0.1), u = (t - t0) / (life * (0.55 + r() * 0.45)), S0 = (1.7 + r() * 2.1) * s, sd = r(), q = r() * 6.28;
      if (u <= 0 || u >= 1) continue;
      const drag = (1 - Math.exp(-(t - t0) * 3.2)) / 1.7, dx = Math.sin(b) * Math.cos(a), dy = Math.sin(b) * Math.sin(a), dz = Math.cos(b);
      sprites.add(SP.fire, x + dx * v * drag, y + dy * v * drag, z + dz * v * drag, S0 * (0.55 + 0.95 * Math.sqrt(u)), u, sd, q + u * 0.7, WHITE, 1, 1);
    }
    const ns = big ? 34 : 15;
    for (let i = 0; i < ns; i++) {
      const a = r() * 6.283, b = Math.acos(r() * 2 - 1), v = (22 + r() * 60) * s, L = 0.35 + r() * (big ? 1 : 0.55);
      if (t > L) continue;
      const D = (q: number) => (1 - Math.exp(-q * 2.2)) / 2.2 * v, d1 = D(t), d0 = D(Math.max(0, t - 0.045)), dx = Math.sin(b) * Math.cos(a), dy = Math.sin(b) * Math.sin(a), dz = Math.cos(b), g = 2.6 * (1 - t / L);
      lines.add(x + dx * d0, y + dy * d0, z + dz * d0, x + dx * d1, y + dy * d1, z + dz * d1, 0.03 * s, 0.11 * s, AMBER, g * 0.2, g, 0.6);
    }
    const np = big ? 26 : 8, lp = big ? 3.8 : 2;
    for (let i = 0; i < np && nd < 420; i++) {
      const a = r() * 6.283, b = Math.acos(r() * 2 - 1), v = (7 + r() * 26) * s, sz = (0.18 + r() * r() * 1.1) * s, w1 = r() * 9 - 4.5, k = clamp((lp - t) / 0.5);
      if (k <= 0) continue;
      const D = (1 - Math.exp(-t * 0.7)) / 0.7 * v; ax.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
      dv.set(x + Math.sin(b) * Math.cos(a) * D, y + Math.sin(b) * Math.sin(a) * D, z + Math.cos(b) * D);
      const gz = dv.z, gy = dv.y, gx = dv.x; if (lines.bend) dv.fromArray(mapped(gx, gy, gz));
      dm.compose(dv, dq.setFromAxisAngle(ax, r() * 6 + w1 * t), ds.setScalar(sz * k)); debris.setMatrixAt(nd++, dm);
      if (t < 0.9 && i % 3 === 0) sprites.add(SP.glow, gx, gy, gz, sz * 2.4, 0, 0, 0, FIRE, 1.1 * (1 - t / 0.9));
    }
  }

  /** The carrier comes apart from inside, breaks, and burns on; and everyone who can leaves it. */
  const W = [0, 0, 0], Q = [0, 0, 0];
  function dying(air: number) {
    const sec = wreck.sec; if (sec < 0) return;
    lines.bend = sprites.bend = null;
    fires(sec, (id, x, y, z, t, s) => { onHalf(x, y, z, sec, W); const q = atCarrier(W[0], W[1], W[2], W); lines.clear = sprites.clear = air > 0.05 ? 1 - fade(air, Math.hypot(q[0], q[1], q[2])) : 1; if (sprites.clear > 0.02) boom({ id, k: 1, x: q[0], y: q[1], d: 0, t: 0, vx: 0, vy: 0, vd: 0, a: 0, s: s * (1 + sec * 0.012) } as unknown as Fx, t, q[2], 1); });
    lines.clear = sprites.clear = 1;
    for (let i = 0; i < LEAVING; i++) {
      const e = leaver(i, sec); if (!e) continue;
      const p = atCarrier(e.p[0], e.p[1], e.p[2], W), L = e.kind ? 0.5 : 0.9, q = atCarrier(e.p[0] - e.v[0] * L, e.p[1] - e.v[1] * L, e.p[2] - e.v[2] * L, Q), g = clamp(e.t * 2) * clamp((14 - e.t) / 2);
      lines.add(q[0], q[1], q[2], p[0], p[1], p[2], 0.2, e.kind ? 1.5 : 1.1, e.kind ? FIRE : AMBER, 0, 2.6 * g, 0.5);
      if (e.kind === 0 && (e.t * 1.6 + i * 0.37) % 1 < 0.18) sprites.add(SP.glow, p[0], p[1], p[2], 9, 0, 0, 0, [1, 0.3, 0.16], 1.6 * g); // its beacon
    }
  }

  return {
    group, flashes,
    update(v, pix) {
      const L = v.level;
      group.visible = !!L;
      flashes.length = 0; nd = 0;
      if (!L) return;
      const m: Mission = L.m, a = L.a, T = m.t - 1 + a, sec = T / 120;
      const Z = (d: number) => L.d - d, Zi = (pd: number, d: number) => L.d - lerp(pd, d, a);
      lines.begin(pix); sprites.begin(); lines.bend = sprites.bend = mapped;
      const sx = L.x, sy = L.y, [px, py, pz] = v.ship.pos; // beside the rail, and in the picture
      const plain = (f: () => void) => { lines.bend = sprites.bend = null; f(); lines.bend = sprites.bend = mapped; }; // for what is placed in the picture itself
      const u3 = [0, 0, 0], own = [0, 0, 0]; { const q = drift(w0(m, v)); rail.toPic(q[0], 0, q[2], L.d, own); }
      /** Something that flies straight: where it is in the picture, and how it moves there as you see it. */
      const fly = (b: { x: number; y: number; d: number; vx: number; vy: number; vd: number }): number[] => { const k = (1 - a) / 120, q = mapped(b.x - b.vx * k, b.y - b.vy * k, Z(b.d - b.vd * k)), x = q[0], y = q[1], z = q[2]; rail.toPic(b.vx, b.vy, b.vd, b.d, u3); return [x, y, z, u3[0] - own[0], u3[1], u3[2] - own[2]]; };

      // ── your rounds: every one of them a tracer, white-hot at its head; the streams show where you have been aiming ──
      plain(() => {
        // out of a barrel roll: a thread of glowing smoke down the middle of the stream (the mean of four rounds, one from
        // each gun), so that you see it wind itself up
        const lately: number[][] = []; let from: number[] | null = null;
        for (const b of m.p) {
          const [x, y, z, vx, vy, vz] = fly(b);
          if (!b.tw) { lately.length = 0; from = null; }
          else {
            lately.push([x, y, z]); if (lately.length > 4) lately.shift();
            const to = [0, 1, 2].map((i) => lately.reduce((q, r) => q + r[i], 0) / lately.length), f = Math.min(1, (1.15 - (b.t + a) / 120) * 2.5);
            if (from && f > 0 && Math.hypot(from[0] - to[0], from[1] - to[1], from[2] - to[2]) < 60) lines.add(from[0], from[1], from[2], to[0], to[1], to[2], 0.3 + (b.t + a) * 0.014, 0.3 + (b.t + a) * 0.014, b.hv === 2 ? AMBER : HUE.weapon, 0.9 * f, 0.9 * f, 0.2);
            from = to;
          }
          const n = b.tw ? 18 : b.hv === 2 ? 15 : b.hv ? 12 : 9.5, V = Math.hypot(vx, vy, vz) || 1, q = Math.min(n, (b.t + a) * V / 120) / V, g = b.hv ? 4.4 : 3.6;
          lines.add(x - vx * q, y - vy * q, z - vz * q, x, y, z, b.hv === 2 ? 0.1 : 0.05, b.hv === 2 ? 0.34 : b.hv ? 0.24 : 0.19, b.hv === 2 ? AMBER : HUE.weapon, 0.25, g, 0.85);
        }
        // the muzzles: where the barrels end, as the ship lies now, each as old as its last round
        const lie = m.mode === 5 ? astern(L.look, v.ship.roll) : { yaw: v.ship.yaw, pitch: -v.ship.pitch, roll: v.ship.roll }, per = (cadence(m) * 4) / 7200, shell = m.p.length > 0 && m.p[m.p.length - 1].hv === 2;
        if (T - m.fired < 6 && m.mode !== 1) for (let j = 0; j < 4; j++) {
          const age = T - m.fired + j / per, n = (((m.gi - 1 - j) % 4) + 4) % 4; if (age > (shell ? 5 : 3.2)) continue;
          const q = muzzle([0, 3, 1, 2][n], m.aim.gx + L.wr[0], m.aim.gy + L.wr[1], lie, m.mode === 5), k = age / (shell ? 5 : 3.2); sprites.add(SP.flash, px + q[0], py + q[1], pz + q[2] - 0.1, m.mode === 5 ? 0.6 : shell ? 1.25 : 0.55 + 0.25 * m.pw[2], k, (m.gi - j) * 0.37, 0, [2.2, 1, 0.5]);
        }
        if (T - m.fired < 3) flashes.push({ x: px, y: py, z: pz - 2, g: shell ? 0.05 : 0.02, c: FIRE });
      });

      // ── theirs: orbs; round and blue or cornered and violet when charged ──
      plain(() => { for (const b of m.b) {
        const [x, y, z, vx, vy, vz] = fly(b), c: RGB = b.k === S.blue ? HUE.shieldB : b.k === S.violet ? HUE.shieldV : AMBER, sz = (b.k === S.small ? 0.85 : b.k === S.heavy ? 1.35 : 1.75) * (m.mode === 5 ? 1.5 : 1);
        sprites.add(b.k === S.violet ? SP.diamond : SP.orb, x, y, z, sz, 0, b.id, b.k === S.violet ? sec * 3 : 0, c, 1.7);
        const q = m.mode === 5 ? 0.12 : 0.05; lines.add(x - vx * q, y - vy * q, z - vz * q, x, y, z, 0.02, sz * 0.32, c, 0, 1.2, 0);
      } });
      // on the way down: your own trail, along the way you flew, until it has thinned out to nothing
      if (m.mode === 5) {
        const q = m.dv.tr, n = q.length / 3, on = v.ship.swung ?? 0, c = Math.cos(v.ship.roll);
        for (const [ox, oy, w0, col] of [[-0.36, 0, 0.1, HUE.shieldB], [0.36, 0, 0.1, HUE.shieldB], [-1.55, -0.15, 0.025, WHITE], [1.55, -0.15, 0.025, WHITE]] as const) {
          let X = sx + ox * c, Y = sy + oy, D0 = L.d - 1.6; const s0 = Math.sin(v.ship.roll) * ox; Y += s0;
          for (let i = n - 1; i >= 0; i--) {
            const D1 = q[i * 3 + 2]; if (D1 > D0 - 2) continue; const x = q[i * 3] + ox * c, y = q[i * 3 + 1] + oy + s0, t = (L.d - D1) / Math.max(60, v.speed), t0 = (L.d - D0) / Math.max(60, v.speed); if (t0 > 2.6) break;
            const f = (k: number) => (1 - Math.min(1, k / 2.6)) ** 2.2, g = (w0 > 0.05 ? 0.9 : 0.55) * on;
            lines.add(X, Y, L.d - D0, x, y, L.d - D1, w0 * (1 + t0 * 5), w0 * (1 + t * 5), col, g * f(t0), g * f(t), 0); X = x; Y = y; D0 = D1;
          }
        }
        for (const e of m.e) if (e.k === K.debris) { const z = Z(lerp(e.pd, e.d, a)), x = lerp(e.px, e.x, a), y = lerp(e.py, e.y, a), r = rng(e.id); for (let i = 0; i < 12; i++) { const k = (sec * 2.2 + i / 12) % 1; sprites.add(SP.fire, x + (r() - 0.5) * 8 * (1 + k), y + (r() - 0.5) * 8 * (1 + k), z + k * 55, 4 + k * 7, 0.1 + k * 0.9, r(), r() * 6, WHITE, 1.1, 0.8); } }
      }
      // rockets: their fire, and the smoke they leave
      for (const e of m.e) if (e.k === K.rocket) plain(() => {
        const [x, y, z, vx, vy, vz] = fly(e), V = Math.hypot(vx, vy, vz) || 1; sprites.add(SP.flash, x - vx / V * 1.6, y - vy / V * 1.6, z - vz / V * 1.6, 2.6, 0.1, sec * 9 + e.id, 0, [2.2, 1, 0.45]); sprites.add(SP.glow, x, y, z, 4.5, 0, 0, 0, FIRE, 1.1);
        for (let i = 0; i < 9; i++) { const t = ((sec * 3 + i / 9) % 1) * 0.55, r = rng(e.id * 31 + i + Math.floor(sec * 3 + i / 9) * 9); if (t < e.t / 120) sprites.add(SP.fire, x - vx * t * 0.8, y - vy * t * 0.8, z - vz * t * 0.8, 0.5 + t * 3.4, 0.3 + t * 1.2, r(), r() * 6, WHITE, 1, 0.7); }
      });

      // ── missiles and their smoke ──
      for (const r of m.r) {
        if (r.t <= 0) continue;
        const z = Z(r.d), p = [...r.tr, r.x, r.y, r.d];
        for (let i = 0; i + 5 < p.length; i += 3) { const g = i / p.length; lines.add(p[i], p[i + 1], Z(p[i + 2]), p[i + 3], p[i + 4], Z(p[i + 5]), 0.28 - g * 0.14, 0.26 - g * 0.14, [0.9, 0.8, 0.72], g * g * 0.42, g * g * 0.48, 0); }
        sprites.add(SP.flash, r.x, r.y, z, 1.7, 0.1, r.t * 0.13, 0, [1.8, 1.1, 0.6]); sprites.add(SP.glow, r.x, r.y, z, 1.5, 0, 0, 0, FIRE, 1.5);
        const sp = Math.hypot(r.vx, r.vy, r.vd) || 1; lines.add(r.x, r.y, z, r.x + r.vx / sp * 1.5, r.y + r.vy / sp * 1.5, z - r.vd / sp * 1.5, 0.13, 0.1, [0.9, 0.9, 0.95], 1, 1, 0.2);
      }
      // ── the drones ──
      for (const q of m.dr) {
        const z = Z(q.d), c: RGB = q.back ? (q.pay[0] > 0.5 ? HUE.drive : q.pay[1] > 0.5 ? polHue(m.pol) : q.pay[2] > 0.5 ? HUE.weapon : [0.6, 0.95, 1]) : [0.6, 0.95, 1], sp = Math.hypot(q.vx, q.vy, q.vd - v.speed) || 1, l = Math.min(7, sp * 0.03);
        lines.add(q.x - q.vx / sp * l, q.y - q.vy / sp * l, z + (q.vd - v.speed) / sp * l, q.x, q.y, z, 0.02, 0.1, c, 0, 1.7, 0.5);
        sprites.add(SP.orb, q.x, q.y, z, q.back ? 0.62 + q.big * 0.3 : 0.42, 0, 0, 0, c, 1.3);
      }

      // ── the effect list ──
      let hits = 0; for (const h of shU.uHit.value) h.w = -1;
      for (const f of m.fx) {
        const t = (T - f.t) / 120, z0 = Z(f.d); if (t < 0) continue;
        switch (f.k) {
          case F.boom: boom(f, t, z0, 0); break;
          case F.bigBoom: boom(f, t, z0, 1); break;
          case F.spark: {
            if (t > 0.3) break; const r = rng(f.id), z = z0 - f.vd * t, x = f.x + f.vx * t, y = f.y + f.vy * t;
            if (t < 0.07) sprites.add(SP.flash, x, y, z + 1, 2.1 * f.s, t / 0.07, r(), 0, f.a ? [1.4, 1.1, 0.8] : [2, 0.9, 0.5]);
            for (let i = 0; i < 6; i++) { const q = r() * 6.28, vv = 14 + r() * 30, u = r() * 22, g = 2 * (1 - t / 0.3), t0 = Math.max(0, t - 0.04); lines.add(x + Math.cos(q) * vv * t0, y + Math.sin(q) * vv * t0, z + u * t0, x + Math.cos(q) * vv * t, y + Math.sin(q) * vv * t, z + u * t, 0.02, 0.07, AMBER, g * 0.2, g, 0.5); }
            break; }
          case F.flak: if (f.a === 9) { // one of yours: sharp, bright, and gone
            if (t > 0.5) break; const r = rng(f.id), z = z0 - f.vd * t; if (t < 0.1) { sprites.add(SP.flash, f.x, f.y, z, 9, t / 0.1, r(), 0, [2.6, 1.7, 0.9]); sprites.add(SP.glow, f.x, f.y, z, 8, 0, 0, 0, FIRE, 1.6 * (1 - t / 0.1)); }
            sprites.add(SP.ring, f.x, f.y, z, 2 + 9 * Math.sqrt(t / 0.5), t / 0.5, r(), 0, [1.5, 0.8, 0.4], 1.2); for (let i = 0; i < 2; i++) sprites.add(SP.fire, f.x + (r() - 0.5) * 3, f.y + (r() - 0.5) * 3, z + r(), 1.6 + t * 5, 0.15 + t * 1.7, r(), r() * 6, WHITE, 1, 0.8);
            for (let i = 0; i < 9; i++) { const q = r() * 6.28, e = r() * 2 - 1, c = Math.sqrt(1 - e * e), vv = 26 + r() * 34, t1 = Math.max(0, t - 0.05), g = 2.4 * (1 - t / 0.5); lines.add(f.x + Math.cos(q) * c * vv * t1, f.y + Math.sin(q) * c * vv * t1, z + e * vv * t1, f.x + Math.cos(q) * c * vv * t, f.y + Math.sin(q) * c * vv * t, z + e * vv * t, 0.02, 0.09, AMBER, g * 0.2, g, 0.5); }
            break; }
          { const r = rng(f.id), near = Math.hypot(f.x - sx, f.y - sy) < 14 && z0 > -50, al = near ? 0.3 : 1, k = near ? 0.45 : 1; /* a hit on you must not hide what is behind it */ if (t < 0.09) { sprites.add(SP.flash, f.x, f.y, z0, 7 * f.s, t / 0.09, r(), 0, [2, 1.5, 1]); flashes.push({ x: f.x, y: f.y, z: z0, g: 0.6 * (1 - t / 0.09), c: WHITE }); }
            for (let i = 0; i < 4; i++) { const u = t / (0.8 + r() * 0.45), q = r() * 6.28, d = (0.6 + 1.3 * Math.sqrt(t)) * f.s; if (u < 1) sprites.add(SP.fire, f.x + Math.cos(q) * d, f.y + Math.sin(q) * d, z0 + r(), (1.1 + r() + t * 1.4) * f.s * k, Math.min(1, 0.32 + u * 0.68), r(), q, WHITE, 1, al); else r(); }
            for (let i = 0; i < 6; i++) { const q = r() * 6.28, vv = (30 + r() * 30) * f.s; if (t < 0.2) lines.add(f.x + Math.cos(q) * vv * t * 0.6, f.y + Math.sin(q) * vv * t * 0.6, z0, f.x + Math.cos(q) * vv * t, f.y + Math.sin(q) * vv * t, z0, 0.02, 0.06, AMBER, 0, 2 * (1 - t / 0.2), 0.4); }
            break; }
          case F.shieldHit: case F.absorb: if (hits < 4 && t < 0.5) { const h = shU.uHit.value[hits++]; h.set(f.x - sx, f.y - sy + (f.k === F.absorb ? 0 : 0.2), -1.6, t / 0.5); if (Math.abs(h.x) + Math.abs(h.y) > 6) h.set(h.x * 0.2, h.y * 0.2, -1.6, t / 0.5);
              if (f.k === F.absorb && t < 0.35) sprites.add(SP.ring, sx, sy, -0.5, 5.5 * (1 - t / 0.35) + 0.5, 0.2, 0, 0, polHue(f.a), 1.8); } break;
          case F.deflect: if (hits < 4 && t < 0.4) shU.uHit.value[hits++].set(f.x - sx, f.y - sy, -1.4, 0.2 + t); break;
          case F.hullHit: { if (t > 0.5) break; const r = rng(f.id); if (t < 0.1) sprites.add(SP.flash, sx, sy, 0, 5, t / 0.1, 0, 0, [2.4, 1.3, 0.7]); for (let i = 0; i < 14; i++) { const q = r() * 6.28, vv = 9 + r() * 24, g = 2.4 * (1 - t / 0.5), t0 = Math.max(0, t - 0.05); lines.add(sx + Math.cos(q) * vv * t0, sy + Math.sin(q) * vv * t0, t0 * 46, sx + Math.cos(q) * vv * t, sy + Math.sin(q) * vv * t, t * 46, 0.02, 0.07, AMBER, 0, g, 0.5); } break; }
          case F.crash: { if (t > 0.7) break; const r = rng(f.id); if (t < 0.1) sprites.add(SP.flash, f.x, f.y, z0, 8, t / 0.1, 0, 0, [2.2, 1.4, 0.8]); for (let i = 0; i < 26; i++) { const q = r() * 6.28, vv = 12 + r() * 44, u = 10 + r() * 60, g = 2.6 * (1 - t / 0.7), t0 = Math.max(0, t - 0.05); lines.add(sx + Math.cos(q) * vv * t0, sy + Math.sin(q) * vv * t0, u * t0, sx + Math.cos(q) * vv * t, sy + Math.sin(q) * vv * t, u * t, 0.02, 0.09, AMBER, 0, g, 0.5); } break; }
          case F.armour: if (t < 0.25) { sprites.add(SP.ring, f.x, f.y, z0 + 2, 1 + t * 14, t / 0.25, f.id, 0, [1, 0.9, 0.7], 1.2); } break;
          case F.rail: {
            if (t > 0.65) break; const c = polHue(f.a), g = (1 - t / 0.65) ** 2, w = 0.16 + f.s * 0.9, R = 640, q0 = mapped(f.x, f.y - 0.3, z0 - 1), x0 = q0[0], y0 = q0[1], z1 = q0[2];
            // straight on from where it was fired, the way you looked then
            const th = rail.turn(f.d) + f.b, C = Math.cos(th), N0 = Math.sin(th), P = (rx: number, ry: number, ah: number): [number, number, number] => { const x = f.vx * ah + rx, z = -ah; return [x0 + x * C + z * N0, y0 + f.vy * ah + ry, z1 - x * N0 + z * C]; };
            plain(() => {
              lines.add(...P(0, 0, 0), ...P(0, 0, R), w * (0.3 + g), w * (0.6 + g * 1.6), c, 5 * g, 5 * g, 1);
              const N = 90; for (let i = 0; i < N; i++) { const q = (i / N) ** 1.5 * 340 + 4, q2 = ((i + 1) / N) ** 1.5 * 340 + 4, an = i * 0.62, an2 = an + 0.62, rr = (0.35 + t * 5.5) * (0.6 + w), gg = 1.7 * g; lines.add(...P(Math.cos(an) * rr, Math.sin(an) * rr, q), ...P(Math.cos(an2) * rr, Math.sin(an2) * rr, q2), 0.05, 0.05, c, gg, gg, 0.2); }
              if (t < 0.14) sprites.add(SP.flash, px, py - 0.3, pz - 3, 7 + f.s * 9, t / 0.14, 0.2, 0, [c[0] * 3 + 0.5, c[1] * 3 + 0.5, c[2] * 3 + 0.5]);
            });
            if (t < 0.14) flashes.push({ x: sx, y: sy, z: -5, g: 1.2 * (1 - t / 0.14), c });
            break; }
          case F.breach: { boom({ ...f, s: f.s * 1.2 } as Fx, t, z0, 1); if (t < 1.1) { const k = t / 1.1; sprites.add(SP.ring, f.x, f.y, z0 - f.vd * t, 10 + 120 * (1 - (1 - k) ** 2), k, 1, 0, [1.4, 1.1, 0.9], 2); } break; }
          case F.coreDeath: {
            const k = clamp(t / 2.6); for (let i = 0; i < 6; i++) { const t2 = t - i * 0.28; if (t2 > 0 && t2 < 2.6) { const r = rng(f.id + i * 13); boom({ ...f, id: f.id + i * 31, x: (r() - 0.5) * 70, y: (r() - 0.5) * 60, s: 1.7 + r() * 1.4 } as Fx, t2, z0, 1); } }
            sprites.add(SP.glow, f.x, f.y, z0, 60 + 130 * k, 0, 0, 0, [2.4, 1.5, 0.7], k * 2.2 * (t < 2.9 ? 1 : 0)); if (t < 1.4) sprites.add(SP.ring, f.x, f.y, z0, 30 + 230 * k, k, 3, 0, [1.8, 1.1, 0.6], 2);
            flashes.push({ x: 0, y: 0, z: z0, g: 6 * (1 - k * 0.5), c: AMBER }); break; }
          case F.giant: {
            // the whole ship goes: far from you, and you see it
            const back: typeof lines.bend = lines.bend; lines.bend = sprites.bend = (x, y, z) => atCarrier(x - 1750, y, z - z0 - 1000, u3); const k = t / 5; const g = t < 0.35 ? t / 0.35 : Math.exp(-(t - 0.35) * 1.5);
            sprites.add(SP.glow, 0, 0, z0, 2600, 0, 0, 0, [3.2, 2.5, 1.7], g * 2.4); sprites.add(SP.star, 0, 0, z0, 900 + 900 * k, 0, 0, 0, [3, 2, 1.1], g * 2);
            for (let i = 0; i < 2; i++) { const u = clamp((t - 0.25 - i * 0.35) / 3.8); if (u > 0 && u < 1) sprites.add(SP.ring, 0, 0, z0, 3600 * (1 - (1 - u) ** 2.4), u, i, i * 0.6, [1.9, 1.35, 1], 1.7); }
            const r = rng(5); for (let i = 0; i < 46; i++) { const q = r() * 6.28, b = Math.acos(r() * 2 - 1), t0 = r() * 0.7, u = (t - 0.2 - t0) / (2.6 + r() * 2), vv = 150 + r() * 620, S0 = 90 + r() * 150, sd = r(); if (u > 0 && u < 1) { const D = (1 - Math.exp(-(t - t0) * 1.1)); sprites.add(SP.fire, Math.sin(b) * Math.cos(q) * vv * D * 1.5, Math.sin(b) * Math.sin(q) * vv * D * 0.8, z0 + Math.cos(b) * vv * D * 1.6, S0 * (0.6 + u), u, sd, q, WHITE); } }
            for (let i = 0; i < 160; i++) { const q = r() * 6.28, b = Math.acos(r() * 2 - 1), vv = 260 + r() * 900, L0 = 1.5 + r() * 2.8; if (t > L0) continue; const D = (x: number) => (1 - Math.exp(-x * 0.8)) * vv * 1.6, d1 = D(t), d0 = D(Math.max(0, t - 0.09)), dx = Math.sin(b) * Math.cos(q), dy = Math.sin(b) * Math.sin(q), dz = Math.cos(b), gg = 3 * (1 - t / L0); lines.add(dx * d0, dy * d0, z0 + dz * d0, dx * d1, dy * d1, z0 + dz * d1, 0.6, 3.2, AMBER, 0, gg, 0.6); }
            lines.bend = sprites.bend = back; break; }
        }
      }

      if (m.mode === 0 || (m.mode === 1 && !m.arena && !m.out)) { flak(L.d, sx, sy, sec, lines, sprites, flashes); barrage(L.d, sx, sy, 62, lines, sprites, flashes); for (const e of m.e) if (e.k === K.frigate && e.hp > 0) screen(e, m.e.filter((q) => q.par === e.id && q.k === K.turret && q.hp > 0 && !q.s && !q.n), Z(lerp(e.pd, e.d, a)), sx, sy, sec, lines, sprites, flashes); }
      // the fleet's engines
      if (L.d > CLEAR - 1400 && L.d < MOUTH + 500) {
        const bend = lines.bend; lines.bend = sprites.bend = null;
        for (let i = 0; i < CRUISERS.length; i++) for (const q of CRUISER_DRIVES) { const c = onCruiser(i, q), p = rail.world(c[0], c[1], c[2], u3); if (p[2] > 60) continue; const x = p[0], y = p[1], z = p[2], w = rail.world(c[0] - q[3] * 9, c[1], c[2], u3), f = 0.9 + 0.1 * Math.sin(sec * 31 + i + q[0]); sprites.add(SP.glow, x, y, z, q[3] * 2.6, 0, 0, 0, [0.7, 0.85, 1.2], 0.9 * f); lines.add(x, y, z, w[0], w[1], w[2], q[3] * 0.85, q[3] * 0.2, [0.45, 0.65, 1.1], 1.1 * f, 0, 0.3); }
        lines.bend = sprites.bend = bend;
      }
      for (const e of m.e) if (e.k === K.gunship && e.hp > 0) { const c = Math.cos(e.yaw), s = Math.sin(e.yaw), x = lerp(e.px, e.x, a), y = lerp(e.py, e.y, a), z = Zi(e.pd, e.d); for (const X of [-8.9, 8.9]) { const p = (l: number) => [x + X * c + l * s, y, z - X * s + l * c], q = p(32), w = p(50 + 3 * Math.sin(sec * 40)); lines.add(q[0], q[1], q[2], w[0], w[1], w[2], 2.6, 0.5, [1, 0.62, 0.3], 1.6, 0, 0.3); sprites.add(SP.glow, q[0], q[1], q[2], 9, 0, 0, 0, [1, 0.62, 0.3], 1); } }

      // guns about to fire glow, with the colour of what is coming
      for (const e of m.e) {
        const x = lerp(e.px, e.x, a), y = lerp(e.py, e.y, a), z = Zi(e.pd, e.d);
        if (e.s > 0 && e.k <= K.turret) { const c = e.pol >= 0 ? polHue(e.pol) : AMBER, k = 1 - e.s / (e.k === K.turret ? 60 : 50); sprites.add(e.pol === 1 ? SP.diamond : SP.orb, x, y, z + 1.5, (e.k === K.node ? 4 : 1.8) * (m.mode === 5 ? 1.5 : 1) * (0.3 + 0.9 * k), 0, 0, sec * 2, c, 0.6 + 1.6 * k); }
      }
      // the ping: a ring that runs out ahead, and where things have been
      if (m.ping > 0 && m.mode !== 1) {
        const t = (m.ping + a) / 120, q = (t % 1.3) / 1.3; sprites.add(SP.ring, sx, sy, -q * 420, 6 + q * 220, 0.8 + q * 0.19, 2, 0, [0.5, 0.9, 1], 2.4);
        for (const e of m.e) { if (e.k > K.turret || Math.abs(e.d - m.d) > m.ping * 9) continue; const p = [...e.tr, e.x, e.y, e.d], c: RGB = m.locks.includes(e.id) ? [1, 0.35, 0.25] : [0.45, 0.85, 1]; for (let i = 0; i + 5 < p.length; i += 3) { const g = (i / p.length) * 0.9; lines.add(p[i], p[i + 1], Z(p[i + 2]), p[i + 3], p[i + 4], Z(p[i + 5]), 0.1, 0.12, c, g, g, 0); } }
      }
      // loading the rail: light gathers at the lance
      if (m.dwell > 0) plain(() => { const sx = px, sy = py, c = polHue(m.pol), k = clamp(m.dwell / 0.4), r = rng(9); sprites.add(SP.orb, sx, sy - 0.35, -3.2, 0.5 + 1.5 * k + 0.1 * Math.sin(sec * 60), 0, 0, 0, c, 1.4 + k); for (let i = 0; i < 12; i++) { const q = r() * 6.28, u = 1 - ((sec * (1.3 + r()) + r()) % 1), R = u * 4.2; lines.add(sx + Math.cos(q) * R, sy - 0.35 + Math.sin(q) * R, -3.2 + u, sx + Math.cos(q) * R * 0.8, sy - 0.35 + Math.sin(q) * R * 0.8, -3.2 + u * 0.8, 0.02, 0.05, c, 0, 1.6 * (1 - u), 0.3); } });
      // low hull: it smokes and spits
      if (m.hull < 0.55 && m.mode !== 1 && m.mode !== 4) plain(() => { const sx = px, sy = py, k = v.wake, r = rng(Math.floor(sec * 24)), n = m.hull < 0.31 ? 9 : 5; for (let i = 0; i < n; i++) { const u = ((sec * 1.6 + i / n) % 1), q = rng(i + Math.floor(sec * 1.6 + i / n) * 17); sprites.add(SP.fire, sx + (q() - 0.5) * 1.6 + u * (q() - 0.5) * 2 + k[0] * u * 17, sy + 0.2 + u * 0.8, pz + k[2] * (1 + u * 17), 0.35 + u * 1.25, 0.3 + u * 0.7, q(), q() * 6, WHITE, 1, 0.8); } if (r() < 0.3) lines.add(sx, sy, 0.5, sx + (r() - 0.5) * 3, sy + (r() - 0.5) * 2, 2 + r() * 3, 0.02, 0.05, AMBER, 0, 2, 0.5); });

      // ── the way out: it burns ahead of you too, and the fire's sparks overtake you ──
      if (m.mode === 3) {
        const heat = clamp(1 - (L.d - m.fire) / 330);
        for (let i = 0; i < 70; i++) { const r = rng(i * 91 + 7), q = r() * 6.28, R = 12 + r() * 30, sp = 60 + r() * 130, z = 20 - ((sec * sp + r() * 400) % 400), g = (0.5 + heat) * 1.3; lines.add(Math.cos(q) * R, Math.sin(q) * R * 0.7, z, Math.cos(q) * R, Math.sin(q) * R * 0.7, z - 3 - sp * 0.02, 0.02, 0.09, FIRE, 0, g, 0.4); }
        for (let c = Math.floor(L.d / 90) - 1; c < L.d / 90 + 9; c++) { const r = rng(c * 131 + 5), at = c * 90 + r() * 60, side = r() * 6.28, trig = at - 330 + r() * 230, t = (L.d - trig) / Math.max(90, v.speed), q = rng(c); if (t > 0 && t < 2.4 && at < EXIT - 40) boom({ id: c * 57, k: 1, x: Math.cos(side) * 50, y: Math.sin(side) * 33, d: at, vx: 0, vy: 0, vd: 0, t: 0, s: 0.9 + q() * 0.7, a: 0, b: 0, c: 0 }, t, Z(at), 1); }
        const zf = Z(m.fire); if (zf < 60) for (let i = 0; i < 40; i++) { const r = rng(i + Math.floor(sec * 7) * 0), q = r() * 6.28, R = Math.sqrt(r()) * 52, u = (sec * (0.6 + r() * 0.5) + r()) % 1; sprites.add(SP.fire, Math.cos(q) * R, Math.sin(q) * R * 0.68, zf - r() * 30, 13 + u * 12, u * 0.6, r(), q + u, WHITE); }
      }
      // dust and embers in the chamber
      if (m.mode === 2) for (let i = 0; i < 90; i++) { const r = rng(i * 17 + 1), an = r() * 6.28 + sec * 0.02, R = 40 + r() * 190, y = (r() - 0.5) * 150 + Math.sin(sec * 0.4 + i) * 4, x = Math.sin(an) * R, z = Z(CORE) + Math.cos(an) * R; lines.add(x, y, z, x + 0.9, y + 0.1, z, 0.03, 0.05, AMBER, 0.1, 0.9, 0); }
      // ── the two sheets, out of the rings to the wall ──
      sheets.update(m, a, sec, L.d, m.boss.phase >= 1 && m.boss.phase <= 4 && L.d > ARENA - 400 && L.d < EXIT && m.mode !== 3);

      const on = m.mode === 1 ? 0 : clamp((m.pw[1] - 0.66) / 0.12) * (m.shield > 0.01 ? 1 : 0) * 0.8 + (m.pw[1] > 0.99 ? 0.9 : 0);
      shield.visible = on > 0 || hits > 0; shield.position.set(px, py, pz + 0.1); shU.uOn.value = on; shU.uT.value = sec; shU.uC.value.setRGB(...polHue(m.pol));
      debris.count = nd; debris.instanceMatrix.needsUpdate = true; debris.visible = nd > 0;
      for (const f of flashes) { const q = mapped(f.x, f.y, f.z); f.x = q[0]; f.y = q[1]; f.z = q[2]; }
      if (m.out) dying(v.air?.k ?? 0);
      lines.end(); sprites.end();
    },
  };
}
