// fx — shots, blasts, sparks, trails, the shield. Everything is a function of the mission's
// effect list and its age (seeded by the effect's id), so a paused or replayed frame shows
// exactly what was there.
import * as THREE from "three";
import type { View } from "../../render/view.ts";
import { F, S, K, type Fx, type Mission } from "../../sim/mission/types.ts";
import { lerp, clamp, rng } from "../../core/math.ts";
import { rail, mapped } from "../../render/bend.ts";
import { BLOW } from "../../sim/mission/index.ts";
import { ARENA, CORE, EXIT } from "../../sim/mission/level1.ts";
import { rays } from "../../sim/mission/boss.ts";
import { barrel } from "../../sim/mission/attitude.ts";
import { flak, screen } from "./flak.ts";
import { Lines, Sprites, SP, type RGB } from "./batch.ts";

export const HUE: Record<string, RGB> = { drive: [0.25, 1, 0.5], shieldB: [0.2, 0.55, 1], shieldV: [0.66, 0.3, 1], weapon: [1, 0.24, 0.16] };
export const polHue = (p: number): RGB => (p === 1 ? HUE.shieldV : HUE.shieldB);
const HOT: RGB = [1, 0.42, 0.14];
const AMBER: RGB = [1, 0.62, 0.18], FIRE: RGB = [1, 0.5, 0.16], WHITE: RGB = [1, 0.95, 0.85];

/** Ages as they are drawn: seconds since it happened. */
export interface Flash { x: number; y: number; z: number; g: number; c: RGB }

export interface FxSystem { group: THREE.Group; update(v: View, pix: number): void; flashes: Flash[] }

export function createFx(): FxSystem {
  const group = new THREE.Group(), lines = new Lines(2600), sprites = new Sprites(1800);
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

  // the sheet of light that sweeps out of the core
  const shU2 = { uC: { value: new THREE.Color() }, uT: { value: 0 }, uG: { value: 0 } };
  const sheetG = new THREE.PlaneGeometry(1, 1, 1, 1); sheetG.translate(0.5, 0, 0);
  const sheet = new THREE.Mesh(sheetG, new THREE.ShaderMaterial({
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: /* glsl */ `varying vec2 vUv; uniform vec3 uC; uniform float uT, uG;
      void main(){ float y = abs(vUv.y - .5)*2., env = smoothstep(1., .75, y)*smoothstep(0., .06, vUv.x)*(1. - vUv.x*.35);
        float a = fract(vUv.y*46. - vUv.x*2.), w = fwidth(vUv.y*46. - vUv.x*2.), l = 1. - smoothstep(.10, .10 + w, abs(a - .5)); l = mix(.2, l, 1. - smoothstep(.3, .8, w));
        float f = fract(vUv.x*7. - uT*3.4), p = smoothstep(.0,.08,f)*smoothstep(.5,.1,f);
        gl_FragColor = vec4(uC*env*uG*(.30 + l*(.5 + p*1.8)), 0.); }`,
    uniforms: shU2, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  }));
  const sheets = [sheet, sheet.clone()]; for (const q of sheets) { q.renderOrder = 18; q.frustumCulled = false; group.add(q); }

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

  /** The carrier comes apart from inside before it goes: fires break out of its far side, nearer and nearer to each other. */
  function dying(m: Mission, sec: number) {
    void sec; const t = m.mt / 120; if (t > BLOW + 0.6) return;
    lines.bend = sprites.bend = null;
    for (let i = 0; i < 46; i++) {
      const r = rng(i * 71 + 9), t0 = 0.2 + (BLOW - 0.3) * Math.sqrt(r()), x = -4500 + r() * 5600, y = (r() - 0.5) * 420, q = rail.world(x, y, -2010 + r() * 30, W), s = 5 + r() * 9;
      if (t > t0 && t < t0 + 2.6) boom({ id: i * 41, k: 1, x: q[0], y: q[1], d: 0, t: 0, vx: 0, vy: 0, vd: 0, a: 0, s } as unknown as Fx, t - t0, q[2], 1);
    }
  }
  const W = [0, 0, 0];

  return {
    group, flashes,
    update(v, pix) {
      const L = v.level;
      group.visible = !!L;
      flashes.length = 0; nd = 0;
      if (!L) return;
      const m: Mission = L.m, a = L.a, T = m.t - 1 + a, sec = T / 120;
      const Z = (d: number) => L.d - d, Zi = (pd: number, d: number) => L.d - lerp(pd, d, a);
      lines.begin(pix); sprites.begin(m.mode === 4); lines.bend = sprites.bend = mapped;
      const sx = v.ship.pos[0], sy = v.ship.pos[1];

      // ── your bolts: red, straight, white-hot in overload ──
      for (const b of m.p) {
        const k = 1 - a, x = b.x - b.vx * k / 120, y = b.y - b.vy * k / 120, z = Z(b.d - b.vd * k / 120), n = b.hv ? 7.5 : 5.2, q = n / 660;
        lines.add(x - b.vx * q, y - b.vy * q, z + (b.vd - v.speed) * q, x, y, z, b.hv ? 0.13 : 0.085, b.hv ? 0.24 : 0.15, HUE.weapon, 0.5, b.hv ? 3.6 : 2.6, b.hv ? 0.8 : 0.45);
      }
      // the muzzles: where the barrels end, as the ship lies now
      const lie = { yaw: v.ship.yaw, pitch: -v.ship.pitch, roll: v.ship.roll };
      if (m.gun > 0 && m.shots > 0) { const big = m.pw[2] >= 0.7, age = (big ? 12 : 13) - m.gun + a; if (age < 4) for (let i = 0; i < (big ? 4 : 1); i++) { const g = big ? i : (m.gi - 1) % 4; const q = barrel(g, lie); sprites.add(SP.flash, sx + q[0], sy + q[1], q[2] - 0.1, big ? 0.8 : 0.55, age / 4, g * 0.3 + m.gi, 0, [1.8, 0.7, 0.4]); } }

      // ── theirs: orbs; round and blue or cornered and violet when charged ──
      for (const b of m.b) {
        const k = 1 - a, x = b.x - b.vx * k / 120, y = b.y - b.vy * k / 120, z = Z(b.d - b.vd * k / 120), pulse = 1;
        const c: RGB = b.k === S.blue ? HUE.shieldB : b.k === S.violet ? HUE.shieldV : AMBER, sz = (b.k === S.small ? 0.85 : b.k === S.heavy ? 1.35 : 1.75) * pulse;
        sprites.add(b.k === S.violet ? SP.diamond : SP.orb, x, y, z, sz, 0, b.id, b.k === S.violet ? sec * 3 : 0, c, 1.7);
        const q = 0.05; lines.add(x - b.vx * q, y - b.vy * q, z + (b.vd - v.speed) * q, x, y, z, 0.02, sz * 0.32, c, 0, 1.2, 0);
      }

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
          case F.flak: { const r = rng(f.id), near = Math.hypot(f.x - sx, f.y - sy) < 14 && z0 > -50, al = near ? 0.3 : 1, k = near ? 0.45 : 1; /* a hit on you must not hide what is behind it */ if (t < 0.09) { sprites.add(SP.flash, f.x, f.y, z0, 7 * f.s, t / 0.09, r(), 0, [2, 1.5, 1]); flashes.push({ x: f.x, y: f.y, z: z0, g: 0.6 * (1 - t / 0.09), c: WHITE }); }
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
            if (t > 0.65) break; const c = polHue(f.a), g = (1 - t / 0.65) ** 2, w = 0.16 + f.s * 0.9, R = 640, x0 = f.x, y0 = f.y - 0.3, z1 = z0 - 1;
            lines.add(x0, y0, z1, x0 + f.vx * R, y0 + f.vy * R, z1 - R, w * (0.3 + g), w * (0.6 + g * 1.6), c, 5 * g, 5 * g, 1);
            const N = 90; for (let i = 0; i < N; i++) { const q = (i / N) ** 1.5 * 340 + 4, q2 = ((i + 1) / N) ** 1.5 * 340 + 4, an = i * 0.62, an2 = an + 0.62, rr = (0.35 + t * 5.5) * (0.6 + w), gg = 1.7 * g; lines.add(x0 + f.vx * q + Math.cos(an) * rr, y0 + f.vy * q + Math.sin(an) * rr, z1 - q, x0 + f.vx * q2 + Math.cos(an2) * rr, y0 + f.vy * q2 + Math.sin(an2) * rr, z1 - q2, 0.05, 0.05, c, gg, gg, 0.2); }
            if (t < 0.14) { sprites.add(SP.flash, sx, sy - 0.3, -3, 7 + f.s * 9, t / 0.14, 0.2, 0, [c[0] * 3 + 0.5, c[1] * 3 + 0.5, c[2] * 3 + 0.5]); flashes.push({ x: sx, y: sy, z: -5, g: 1.2 * (1 - t / 0.14), c }); }
            break; }
          case F.breach: { boom({ ...f, s: f.s * 1.2 } as Fx, t, z0, 1); if (t < 1.1) { const k = t / 1.1; sprites.add(SP.ring, f.x, f.y, z0 - f.vd * t, 10 + 120 * (1 - (1 - k) ** 2), k, 1, 0, [1.4, 1.1, 0.9], 2); } break; }
          case F.coreDeath: {
            const k = clamp(t / 2.6); for (let i = 0; i < 6; i++) { const t2 = t - i * 0.28; if (t2 > 0 && t2 < 2.6) { const r = rng(f.id + i * 13); boom({ ...f, id: f.id + i * 31, x: (r() - 0.5) * 70, y: (r() - 0.5) * 60, s: 1.7 + r() * 1.4 } as Fx, t2, z0, 1); } }
            sprites.add(SP.glow, f.x, f.y, z0, 60 + 130 * k, 0, 0, 0, [2.4, 1.5, 0.7], k * 2.2 * (t < 2.9 ? 1 : 0)); if (t < 1.4) sprites.add(SP.ring, f.x, f.y, z0, 30 + 230 * k, k, 3, 0, [1.8, 1.1, 0.6], 2);
            flashes.push({ x: 0, y: 0, z: z0, g: 6 * (1 - k * 0.5), c: AMBER }); break; }
          case F.giant: {
            // seen from in front of you, looking back: the whole ship goes
            const k = t / 5; const g = t < 0.35 ? t / 0.35 : Math.exp(-(t - 0.35) * 1.5);
            sprites.add(SP.glow, 0, 0, z0, 2600, 0, 0, 0, [3.2, 2.5, 1.7], g * 2.4); sprites.add(SP.star, 0, 0, z0, 900 + 900 * k, 0, 0, 0, [3, 2, 1.1], g * 2);
            for (let i = 0; i < 2; i++) { const u = clamp((t - 0.25 - i * 0.35) / 3.8); if (u > 0 && u < 1) sprites.add(SP.ring, 0, 0, z0, 3600 * (1 - (1 - u) ** 2.4), u, i, i * 0.6, [1.9, 1.35, 1], 1.7); }
            const r = rng(5); for (let i = 0; i < 46; i++) { const q = r() * 6.28, b = Math.acos(r() * 2 - 1), t0 = r() * 0.7, u = (t - 0.2 - t0) / (2.6 + r() * 2), vv = 150 + r() * 620, S0 = 90 + r() * 150, sd = r(); if (u > 0 && u < 1) { const D = (1 - Math.exp(-(t - t0) * 1.1)); sprites.add(SP.fire, Math.sin(b) * Math.cos(q) * vv * D * 1.5, Math.sin(b) * Math.sin(q) * vv * D * 0.8, z0 + Math.cos(b) * vv * D * 1.6, S0 * (0.6 + u), u, sd, q, WHITE); } }
            for (let i = 0; i < 160; i++) { const q = r() * 6.28, b = Math.acos(r() * 2 - 1), vv = 260 + r() * 900, L0 = 1.5 + r() * 2.8; if (t > L0) continue; const D = (x: number) => (1 - Math.exp(-x * 0.8)) * vv * 1.6, d1 = D(t), d0 = D(Math.max(0, t - 0.09)), dx = Math.sin(b) * Math.cos(q), dy = Math.sin(b) * Math.sin(q), dz = Math.cos(b), gg = 3 * (1 - t / L0); lines.add(dx * d0, dy * d0, z0 + dz * d0, dx * d1, dy * d1, z0 + dz * d1, 0.6, 3.2, AMBER, 0, gg, 0.6); }
            break; }
        }
      }

      if (m.mode === 0 || m.mode === 1) { flak(L.d, sx, sy, sec, lines, sprites, flashes); for (const e of m.e) if (e.k === K.frigate && e.hp > 0) screen(e.id, e.x, e.y, Z(lerp(e.pd, e.d, a)), e.vd, sx, sy, sec, lines, sprites, flashes); }

      // guns about to fire glow, with the colour of what is coming
      for (const e of m.e) {
        const x = lerp(e.px, e.x, a), y = lerp(e.py, e.y, a), z = Zi(e.pd, e.d);
        if (e.s > 0 && e.k !== K.core) { const c = e.pol >= 0 ? polHue(e.pol) : AMBER, k = 1 - e.s / (e.k === K.turret ? 60 : 50); sprites.add(e.pol === 1 ? SP.diamond : SP.orb, x, y, z + 1.5, (e.k === K.emitter ? 4.5 : 1.8) * (0.3 + 0.9 * k), 0, 0, sec * 2, c, 0.6 + 1.6 * k); }
        // the emitters hold the core by a line of light each
        if (e.k === K.emitter) { const c = polHue(e.pol), zc = Z(CORE); for (let i = 0; i < 7; i++) { const q = i / 7, q2 = (i + 1) / 7, j = (u: number, s: number) => Math.sin(u * 19 + sec * 23 + s + e.id) * 1.8 * Math.sin(u * 3.14); lines.add(lerp(x, 0, q) + j(q, 0), lerp(y, 0, q) + j(q, 2), lerp(z, zc, q), lerp(x, 0, q2) + j(q2, 0), lerp(y, 0, q2) + j(q2, 2), lerp(z, zc, q2), 0.5, 0.5, c, 1.3, 1.3, 0.35); } }
      }
      // the ping: a ring that runs out ahead, and where things have been
      if (m.ping > 0 && m.mode !== 1) {
        const t = (m.ping + a) / 120, q = (t % 1.3) / 1.3; sprites.add(SP.ring, sx, sy, -q * 420, 6 + q * 220, 0.8 + q * 0.19, 2, 0, [0.5, 0.9, 1], 2.4);
        for (const e of m.e) { if (e.k > K.turret || e.d - m.d > m.ping * 9) continue; const p = [...e.tr, e.x, e.y, e.d], c: RGB = m.locks.includes(e.id) ? [1, 0.35, 0.25] : [0.45, 0.85, 1]; for (let i = 0; i + 5 < p.length; i += 3) { const g = (i / p.length) * 0.9; lines.add(p[i], p[i + 1], Z(p[i + 2]), p[i + 3], p[i + 4], Z(p[i + 5]), 0.1, 0.12, c, g, g, 0); } }
      }
      // loading the rail: light gathers at the lance
      if (m.dwell > 0) { const c = polHue(m.pol), k = clamp(m.dwell / 0.4), r = rng(9); sprites.add(SP.orb, sx, sy - 0.35, -3.2, 0.5 + 1.5 * k + 0.1 * Math.sin(sec * 60), 0, 0, 0, c, 1.4 + k); for (let i = 0; i < 12; i++) { const q = r() * 6.28, u = 1 - ((sec * (1.3 + r()) + r()) % 1), R = u * 4.2; lines.add(sx + Math.cos(q) * R, sy - 0.35 + Math.sin(q) * R, -3.2 + u, sx + Math.cos(q) * R * 0.8, sy - 0.35 + Math.sin(q) * R * 0.8, -3.2 + u * 0.8, 0.02, 0.05, c, 0, 1.6 * (1 - u), 0.3); } }
      // low hull: it smokes and spits
      if (m.hull < 0.55 && m.mode !== 1 && m.mode !== 4) { const r = rng(Math.floor(sec * 24)), n = m.hull < 0.31 ? 9 : 5; for (let i = 0; i < n; i++) { const u = ((sec * 1.6 + i / n) % 1), q = rng(i + Math.floor(sec * 1.6 + i / n) * 17); sprites.add(SP.fire, sx + (q() - 0.5) * 1.6 + u * (q() - 0.5) * 2, sy + 0.2 + u * 0.8, 1 + u * 17, 0.35 + u * 1.25, 0.3 + u * 0.7, q(), q() * 6, WHITE, 1, 0.8); } if (r() < 0.3) lines.add(sx, sy, 0.5, sx + (r() - 0.5) * 3, sy + (r() - 0.5) * 2, 2 + r() * 3, 0.02, 0.05, AMBER, 0, 2, 0.5); }

      // ── the way out: it burns ahead of you too, and the fire's sparks overtake you ──
      if (m.mode === 3) {
        const heat = clamp(1 - (L.d - m.fire) / 330);
        for (let i = 0; i < 70; i++) { const r = rng(i * 91 + 7), q = r() * 6.28, R = 12 + r() * 30, sp = 60 + r() * 130, z = 20 - ((sec * sp + r() * 400) % 400), g = (0.5 + heat) * 1.3; lines.add(Math.cos(q) * R, Math.sin(q) * R * 0.7, z, Math.cos(q) * R, Math.sin(q) * R * 0.7, z - 3 - sp * 0.02, 0.02, 0.09, FIRE, 0, g, 0.4); }
        for (let c = Math.floor(L.d / 90) - 1; c < L.d / 90 + 9; c++) { const r = rng(c * 131 + 5), at = c * 90 + r() * 60, side = r() * 6.28, trig = at - 330 + r() * 230, t = (L.d - trig) / Math.max(90, v.speed), q = rng(c); if (t > 0 && t < 2.4 && at < EXIT - 40) boom({ id: c * 57, k: 1, x: Math.cos(side) * 50, y: Math.sin(side) * 33, d: at, vx: 0, vy: 0, vd: 0, t: 0, s: 0.9 + q() * 0.7, a: 0, b: 0, c: 0 }, t, Z(at), 1); }
        const zf = Z(m.fire); if (zf < 60) for (let i = 0; i < 40; i++) { const r = rng(i + Math.floor(sec * 7) * 0), q = r() * 6.28, R = Math.sqrt(r()) * 52, u = (sec * (0.6 + r() * 0.5) + r()) % 1; sprites.add(SP.fire, Math.cos(q) * R, Math.sin(q) * R * 0.68, zf - r() * 30, 13 + u * 12, u * 0.6, r(), q + u, WHITE); }
      }
      // dust and embers in the chamber
      if (m.mode === 2) for (let i = 0; i < 90; i++) { const r = rng(i * 17 + 1), an = r() * 6.28 + v.level!.m.boss.a + sec * 0.02, R = 40 + r() * 190, y = (r() - 0.5) * 150 + Math.sin(sec * 0.4 + i) * 4, x = Math.sin(an) * R, z = Z(CORE) + Math.cos(an) * R; if (z < 4) lines.add(x, y, z, x + 0.9, y + 0.1, z, 0.03, 0.05, AMBER, 0.1, 0.9, 0); }
      // ── the two walls of light, from their projectors out to the chamber's wall ──
      const walls = m.mode === 2 && (m.boss.phase === 2 || m.boss.phase === 3); for (const q of sheets) q.visible = walls;
      if (walls) {
        const an = rays(lerp(m.boss.pray, m.boss.ray, a)), zc = Z(CORE), up = m.boss.phase === 2 ? clamp((m.boss.t + a) / 90) : 1;
        shU2.uC.value.setRGB(...HOT); shU2.uT.value = sec; shU2.uG.value = 1.5 * up;
        sheets.forEach((q, i) => {
          const s = Math.sin(an[i]), c = Math.cos(an[i]), R0 = i ? 72 : 58, R1 = R0 + (246 - R0) * up;
          q.position.set(s * R0, 0, zc + c * R0); q.scale.set(R1 - R0, 150, 1); q.rotation.set(0, an[i] - Math.PI / 2, 0);
          for (let k = -3; k <= 3; k++) lines.add(s * R0, k * 3, zc + c * R0, s * R1, k * 24, zc + c * R1, 0.5, 0.35, HOT, 2.4 * up, 1.4 * up, 0.5);
          sprites.add(SP.glow, s * R0, 0, zc + c * R0, 26, 0, 0, 0, HOT, 1.6 * up);
          if (Math.abs(an[i]) < 0.35) flashes.push({ x: s * 150, y: 0, z: 4, g: 1.1, c: HOT });
        });
      }

      const on = m.mode === 1 ? 0 : clamp((m.pw[1] - 0.66) / 0.12) * (m.shield > 0.01 ? 1 : 0) * 0.8 + (m.pw[1] > 0.99 ? 0.9 : 0);
      shield.visible = on > 0 || hits > 0; shield.position.set(sx, sy, 0.1); shU.uOn.value = on; shU.uT.value = sec; shU.uC.value.setRGB(...polHue(m.pol));
      debris.count = nd; debris.instanceMatrix.needsUpdate = true; debris.visible = nd > 0;
      for (const f of flashes) { const q = mapped(f.x, f.y, f.z); f.x = q[0]; f.y = q[1]; f.z = q[2]; }
      if (m.mode === 4) dying(m, sec);
      lines.end(); sprites.end();
    },
  };
}
