// fx — shots, blasts, sparks, trails, the shield. Everything is a function of the mission's
// effect list and its age (seeded by the effect's id), so a paused or replayed frame shows
// exactly what was there.
import { RINGS, TRAIN } from "../../sim/mission/ground.ts";
import { ringAt } from "../../sim/mission/training.ts";
import { SKIN } from "../../render/skin.ts";
import * as THREE from "three";
import type { View } from "../../render/view.ts";
import type { World } from "../../sim/world.ts";
import { drift } from "../../sim/mission/see.ts";
import { F, S, K, type Fx, type Mission } from "../../sim/mission/types.ts";
import { lerp, clamp, rng } from "../../core/math.ts";
import { atCarrier, rail, mapped, wreck } from "../../render/bend.ts";
import { ofWarp, warpBurst } from "../level/warpburst.ts";
import { PING, TRAIL, lit, litMark } from "../../sim/mission/ping.ts";
import { MINE } from "../../sim/mission/spurs.ts";
import { QUIET, TUNNEL_END, CLEAR, CORE, EXIT, MOUTH } from "../../sim/mission/level1.ts";
import { allDead, Nr, ST, bare, onCruiserSide, standing } from "../../sim/mission/standing.ts";
import { cadence } from "../../sim/mission/energy.ts";
import { createSheets } from "./sheets.ts";
import { fade } from "../air/haze.ts";
import { fires, leaver, LEAVING, onHalf } from "../level/fall.ts";
import { astern, muzzle, toWorld } from "../../sim/mission/attitude.ts";
import { CRUISERS, CRUISER_DRIVES, onCruiser } from "../../sim/mission/fleet.ts";
import { DOCK, ablaze } from "../../sim/mission/saucer.ts";
import { SAUCER } from "../../sim/mission/spurs.ts";
import { game } from "../blast/game.ts";
import { own } from "../wreck/index.ts";
import { barrage, flak, screen } from "./flak.ts";
import { Lines, Sprites, SP, type RGB } from "./batch.ts";

export const HUE: Record<string, RGB> = { drive: [0.25, 1, 0.5], shieldB: [0.2, 0.55, 1], shieldV: [0.66, 0.3, 1], weapon: [1, 0.24, 0.16] };
export const polHue = (p: number): RGB => (p === 1 ? HUE.shieldV : HUE.shieldB);
const AMBER: RGB = [1, 0.62, 0.18], TRACER: RGB = [1, 0.46, 0.17], FIRE: RGB = [1, 0.5, 0.16], WHITE: RGB = [1, 0.95, 0.85];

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

  // the shield: a skin round the ship (render/skin.ts), seen where it is hit, and all of it while it is in overload.
  // vP: metres of the ship. The lattice lies on it from above; on its sides, seen edge on, the rim's light takes over
  const shU = { uHit: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, -1)) }, uC: { value: new THREE.Color() }, uOn: { value: 0 }, uT: { value: 0 } };
  const bubble = new THREE.SphereGeometry(1, 48, 32).scale(1.62 / 0.113, 0.8 / 0.113, 2.1 / 0.113); // (a ship without a skin)
  const shield = new THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>(bubble, new THREE.ShaderMaterial({
    vertexShader: `varying vec3 vP, vM, vN, vV; void main(){ vP = position; vM = normal; vec4 w = modelMatrix*vec4(position,1.); vN = normalize(mat3(modelMatrix)*normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vP, vM, vN, vV; uniform vec4 uHit[4]; uniform vec3 uC; uniform float uOn, uT;
      float hexd(vec2 p){ p = abs(p); return max(dot(p, normalize(vec2(1., 1.7320508))), p.x); }
      float cells(vec2 uv){ vec2 r = vec2(1., 1.7320508), h = r*.5, a = mod(uv, r) - h, b = mod(uv - h, r) - h; vec2 g = dot(a,a) < dot(b,b) ? a : b; return .5 - hexd(g); }
      void main(){
        vec2 uv = vP.xz*.42; float c = cells(uv), w = fwidth(c), up = smoothstep(.25, .7, abs(normalize(vM).y));
        float line = (1. - smoothstep(.03, .03 + w*1.4, c)) * up * (1. - smoothstep(.25, .6, w)), rim = pow(max(1. - abs(dot(normalize(vN), normalize(vV))), 0.), 2.5);
        float g = uOn*(rim*.55 + line*.12*(.5 + rim) + .012);
        for (int i = 0; i < 4; i++) if (uHit[i].w >= 0.) { float a = uHit[i].w, d = distance(vP, uHit[i].xyz)/9.; float q = a*2.6, wave = 1. - smoothstep(.0, .22, abs(d - q)); g += (wave*(.3 + line*1.6 + rim*.5) + (1. - smoothstep(0., .5, d))*(1. - a*2.)*step(a,.5)*1.2) * (1. - a) * .9; }
        if (g < .004) discard;
        gl_FragColor = vec4(uC*g*1.6, 0.);
      }`,
    uniforms: shU, transparent: true, depthWrite: false, side: THREE.FrontSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  }));
  shield.renderOrder = 21; shield.rotation.order = "YXZ"; group.add(shield);
  // a hit stays where it struck: the point of the skin nearest to where it came from
  const struck = new Map<number, THREE.Vector3>(), hv = new THREE.Vector3(), sq = new THREE.Quaternion();
  const hit = (id: number, x: number, y: number, z: number, age: number, to: THREE.Vector4) => {
    let p = struck.get(id);
    if (!p) {
      const g = shield.geometry.getAttribute("position").array; let best = Infinity, at = 0;
      hv.set(x, y, z).applyQuaternion(sq.copy(shield.quaternion).invert()).divideScalar(shield.scale.x);
      for (let i = 0; i < g.length; i += 3) { const d = (g[i] - hv.x) ** 2 + (g[i + 1] - hv.y) ** 2 + (g[i + 2] - hv.z) ** 2; if (d < best) { best = d; at = i; } }
      if (struck.size > 40) struck.clear();
      struck.set(id, (p = new THREE.Vector3(g[at], g[at + 1], g[at + 2])));
    }
    to.set(p.x, p.y, p.z, age);
  };

  // the reactor's sheets of plasma
  const sheets = createSheets(); group.add(sheets.group);

  const flashes: Flash[] = [];

  const broke = (m: Mission, f: Fx) => f.a === K.plate || !!m.wr?.some((q) => q.t === f.t && q.x === f.x && q.y === f.y && (q.k !== K.you || own.has));
  /** A blast: flash, ring, balls of fire that turn to soot, sparks, plates. */
  function boom(f: Fx, t: number, z0: number, big: number, torn = false) { // torn: its own pieces fly off (systems/wreck), so no drawn fire hides them, and no plates stand in for them
    const r = rng(f.id * 7 + 3), s = f.s * (big ? 2.3 : 1), life = big ? 2.6 : 1.15, x = f.x + f.vx * t * 0.7, y = f.y + f.vy * t * 0.7, z = z0 - f.vd * t;
    if (t < 0) return; if (ofWarp(f.a)) return warpBurst(f, t, z0, big, lines, sprites, flashes); // (nothing in them burns)
    if (game.on) { if (!torn || f.a === K.rock || f.a === K.plate) game.boom(f, t, z0, big, lines.clear, !lines.bend); return; } // simulated (systems/blast); a wreck brings its own
    if (t < 0.28) flashes.push({ x, y, z, g: (1 - t / 0.28) * s * 1.5, c: WHITE });
    if (t < 0.16) sprites.add(SP.flash, x, y, z, 15 * s, t / 0.16, r(), 0, [2.4, 1.9, 1.3]);
    if (t < 0.12) sprites.add(SP.glow, x, y, z, 11 * s, 0, 0, 0, [3, 2.2, 1.4], 1 - t / 0.12);
    if (t < 0.55) { const k = t / 0.55; sprites.add(SP.ring, x, y, z, (3 + 21 * (1 - (1 - k) ** 2.6)) * s, k, r(), r() * 6, [1.6, 0.85, 0.42], 1.5); }
    const n = torn ? 0 : big ? 17 : 8;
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
    const np = torn ? 0 : big ? 26 : 8, lp = big ? 3.8 : 2;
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
      shield.geometry = (v.level!.m.wings > 0.5 ? SKIN.fast : SKIN.battle) ?? bubble;
      shield.position.set(px, py, pz); shield.rotation.set(-v.ship.pitch, v.ship.yaw, v.ship.roll); shield.scale.setScalar(SKIN.battle ? SKIN.scale : 0.113);
      const plain = (f: () => void) => { lines.bend = sprites.bend = null; f(); lines.bend = sprites.bend = mapped; }; // for what is placed in the picture itself
      const u3 = [0, 0, 0], own = [0, 0, 0]; { const q = drift(w0(m, v)); rail.toPic(q[0], 0, q[2], L.d, own); }
      /** Something that flies straight: where it is in the picture, and how it moves there as you see it. */
      const fly = (b: { x: number; y: number; d: number; vx: number; vy: number; vd: number }): number[] => { const k = (1 - a) / 120, q = mapped(b.x - b.vx * k, b.y - b.vy * k, Z(b.d - b.vd * k)), x = q[0], y = q[1], z = q[2]; rail.toPic(b.vx, b.vy, b.vd, b.d, u3); return [x, y, z, u3[0] - own[0], u3[1], u3[2] - own[2]]; };

      // ── your rounds: every one of them a short, separate dash. From each barrel they hang in a string of beads, and the
      // strings show where you have been aiming, and how you have rolled. At this rate a round flies further in one picture
      // than the gap to the next: the eye would see the strings stand still, or run backwards. So every fifth is brighter ──
      plain(() => {
        for (const b of m.p) {
          const [x, y, z, vx, vy, vz] = fly(b), V = Math.hypot(vx, vy, vz) || 1, hot = Math.floor(b.n / 4) % 5 === 0 ? 1 : 0, far = Math.hypot(x, y, z), w = (0.045 + far * 0.0012) * (b.hv === 2 ? 1.5 : hot ? 1.3 : 1), q = Math.min(2.2 + far * 0.006 + (b.hv === 2 ? 1.2 : 0), ((b.t + a) * V) / 120) / V;
          lines.add(x - vx * q, y - vy * q, z - vz * q, x, y, z, w, w, b.hv === 2 ? AMBER : TRACER, hot ? 4.4 : 2.4, hot ? 5 : 2.8, 0.22);
        }
        // the muzzles: where the barrels end, as the ship lies now, each as old as its last round
        const lie = m.mode === 5 ? astern(L.look, v.ship.roll) : { yaw: v.ship.yaw, pitch: -v.ship.pitch, roll: v.ship.roll }, per = (cadence(m) * 4) / 7200, shell = m.pw[2] > 0.99;
        if (T - m.fired < 6 && m.mode !== 1) for (let j = 0; j < 4; j++) {
          const age = T - m.fired + j / per, n = (((m.gi - 1 - j) % 4) + 4) % 4; if (age > (shell ? 5 : 3.2)) continue;
          const q = muzzle([0, 3, 1, 2][n], m.aim.gx + L.wr[0], m.aim.gy + L.wr[1], lie, m.mode === 5), k = age / (shell ? 5 : 3.2); sprites.add(SP.flash, px + q[0], py + q[1], pz + q[2] - 0.1, m.mode === 5 ? 0.35 : shell ? 0.6 : 0.3 + 0.15 * m.pw[2], k, (m.gi - j) * 0.37, 0, [2.2, 1, 0.5]);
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
        for (const e of m.e) if (e.k === K.debris) { const z = Z(lerp(e.pd, e.d, a)), x = lerp(e.px, e.x, a), y = lerp(e.py, e.y, a), r = rng(e.id); if (game.on) { const q = mapped(x, y, z), p = [q[0], q[1], q[2]], w = mapped(x, y, z - 2); for (let i = 0; i < 3; i++) game.burning(e.id * 7 + i, p[0] + (r() - 0.5) * 7, p[1] + (r() - 0.5) * 7, p[2], (w[0] - p[0]) * 40, (w[1] - p[1]) * 40, (w[2] - p[2]) * 40, 5 + (e.t + a) / 120, 1.1 + r(), e.d); continue; } for (let i = 0; i < 12; i++) { const k = (sec * 2.2 + i / 12) % 1; sprites.add(SP.fire, x + (r() - 0.5) * 8 * (1 + k), y + (r() - 0.5) * 8 * (1 + k), z + k * 55, 4 + k * 7, 0.1 + k * 0.9, r(), r() * 6, WHITE, 1.1, 0.8); } }
      }
      // rockets: their fire, and the smoke they leave
      for (const e of m.e) if (e.k === K.rocket) plain(() => {
        const [x, y, z, vx, vy, vz] = fly(e), V = Math.hypot(vx, vy, vz) || 1; sprites.add(SP.flash, x - vx / V * 1.6, y - vy / V * 1.6, z - vz / V * 1.6, 2.6, 0.1, sec * 9 + e.id, 0, [2.2, 1, 0.45]); sprites.add(SP.glow, x, y, z, 4.5, 0, 0, 0, FIRE, 1.1);
        if (game.on) { game.burning(e.id, x, y, z, vx, vy, vz, (e.t + a) / 120, 0.2, e.d); return; }
        for (let i = 0; i < 9; i++) { const t = ((sec * 3 + i / 9) % 1) * 0.55, r = rng(e.id * 31 + i + Math.floor(sec * 3 + i / 9) * 9); if (t < e.t / 120) sprites.add(SP.fire, x - vx * t * 0.8, y - vy * t * 0.8, z - vz * t * 0.8, 0.5 + t * 3.4, 0.3 + t * 1.2, r(), r() * 6, WHITE, 1, 0.7); }
      });

      // ── missiles and their smoke ──
      for (const r of m.r) {
        if (r.t <= 0) continue;
        const z = Z(r.d), p = [...r.tr, r.x, r.y, r.d];
        for (let i = 0; i + 5 < p.length; i += 3) { const g = i / p.length; lines.add(p[i], p[i + 1], Z(p[i + 2]), p[i + 3], p[i + 4], Z(p[i + 5]), 0.28 - g * 0.14, 0.26 - g * 0.14, [0.9, 0.8, 0.72], g * g * 0.42, g * g * 0.48, 0); }
        const sp = Math.hypot(r.vx, r.vy, r.vd) || 1; lines.add(r.x, r.y, z, r.x + r.vx / sp * 1.5, r.y + r.vy / sp * 1.5, z - r.vd / sp * 1.5, 0.13, 0.1, [0.9, 0.9, 0.95], 1, 1, 0.2);
        // its engine: a narrow flame behind it that flickers, and little more light than that
        const q = r.t * 7.3, L = 2.1 + 0.5 * Math.sin(q) + 0.3 * Math.sin(q * 2.7), ux = r.vx / sp, uy = r.vy / sp, uz = -r.vd / sp;
        lines.add(r.x, r.y, z, r.x - ux * L, r.y - uy * L, z - uz * L, 0.17, 0.02, FIRE, 1.5, 0, 0.5); lines.add(r.x, r.y, z, r.x - ux * L * 0.45, r.y - uy * L * 0.45, z - uz * L * 0.45, 0.09, 0.02, WHITE, 1.8, 0.2, 0.2);
        sprites.add(SP.glow, r.x - ux * 0.2, r.y - uy * 0.2, z - uz * 0.2, 0.55, 0, 0, 0, FIRE, 0.9);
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
          case F.boom: boom(f, t, z0, 0, broke(m, f)); break;
          case F.bigBoom: boom(f, t, z0, 1, broke(m, f)); break;
          case F.spark: {
            if (t > 0.3) break; const r = rng(f.id), z = z0 - f.vd * t, x = f.x + f.vx * t, y = f.y + f.vy * t;
            if (t < 0.07) sprites.add(SP.flash, x, y, z + 1, 2.1 * f.s, t / 0.07, r(), 0, f.a ? [1.4, 1.1, 0.8] : [2, 0.9, 0.5]);
            for (let i = 0; i < 6; i++) { const q = r() * 6.28, vv = 14 + r() * 30, u = r() * 22, g = 2 * (1 - t / 0.3), t0 = Math.max(0, t - 0.04); lines.add(x + Math.cos(q) * vv * t0, y + Math.sin(q) * vv * t0, z + u * t0, x + Math.cos(q) * vv * t, y + Math.sin(q) * vv * t, z + u * t, 0.02, 0.07, AMBER, g * 0.2, g, 0.5); }
            break; }
          case F.flak: if (f.a === 9) { // one of yours: sharp, bright, and gone
            if (game.on) { game.at("flak", f.id, 3.6, f.x, f.y, z0, [0, 0, -f.vd], t, { fire: 0.5, bits: 0.8, last: 0.7, slow: 0.7 }); break; }
            if (t > 0.5) break; const r = rng(f.id), z = z0 - f.vd * t; if (t < 0.1) { sprites.add(SP.flash, f.x, f.y, z, 9, t / 0.1, r(), 0, [2.6, 1.7, 0.9]); sprites.add(SP.glow, f.x, f.y, z, 8, 0, 0, 0, FIRE, 1.6 * (1 - t / 0.1)); }
            sprites.add(SP.ring, f.x, f.y, z, 2 + 9 * Math.sqrt(t / 0.5), t / 0.5, r(), 0, [1.5, 0.8, 0.4], 1.2); for (let i = 0; i < 2; i++) sprites.add(SP.fire, f.x + (r() - 0.5) * 3, f.y + (r() - 0.5) * 3, z + r(), 1.6 + t * 5, 0.15 + t * 1.7, r(), r() * 6, WHITE, 1, 0.8);
            for (let i = 0; i < 9; i++) { const q = r() * 6.28, e = r() * 2 - 1, c = Math.sqrt(1 - e * e), vv = 26 + r() * 34, t1 = Math.max(0, t - 0.05), g = 2.4 * (1 - t / 0.5); lines.add(f.x + Math.cos(q) * c * vv * t1, f.y + Math.sin(q) * c * vv * t1, z + e * vv * t1, f.x + Math.cos(q) * c * vv * t, f.y + Math.sin(q) * c * vv * t, z + e * vv * t, 0.02, 0.09, AMBER, g * 0.2, g, 0.5); }
            break; }
          { const r = rng(f.id), near = Math.hypot(f.x - sx, f.y - sy) < 14 && z0 > -50, al = near ? 0.3 : 1, k = near ? 0.45 : 1; /* a hit on you must not hide what is behind it */ if (t < 0.09) { sprites.add(SP.flash, f.x, f.y, z0, 7 * f.s, t / 0.09, r(), 0, [2, 1.5, 1]); flashes.push({ x: f.x, y: f.y, z: z0, g: 0.6 * (1 - t / 0.09), c: WHITE }); }
            if (game.on) { game.flak(f.id, 0.7 * f.s * (near ? 0.7 : 1), f.x, f.y, z0, 0, t, near ? 0.4 : 1, false); break; }
            for (let i = 0; i < 4; i++) { const u = t / (0.8 + r() * 0.45), q = r() * 6.28, d = (0.6 + 1.3 * Math.sqrt(t)) * f.s; if (u < 1) sprites.add(SP.fire, f.x + Math.cos(q) * d, f.y + Math.sin(q) * d, z0 + r(), (1.1 + r() + t * 1.4) * f.s * k, Math.min(1, 0.32 + u * 0.68), r(), q, WHITE, 1, al); else r(); }
            for (let i = 0; i < 6; i++) { const q = r() * 6.28, vv = (30 + r() * 30) * f.s; if (t < 0.2) lines.add(f.x + Math.cos(q) * vv * t * 0.6, f.y + Math.sin(q) * vv * t * 0.6, z0, f.x + Math.cos(q) * vv * t, f.y + Math.sin(q) * vv * t, z0, 0.02, 0.06, AMBER, 0, 2 * (1 - t / 0.2), 0.4); }
            break; }
          case F.shieldHit: case F.absorb: if (hits < 4 && t < 0.5) { let hx = f.x - sx, hy = f.y - sy + (f.k === F.absorb ? 0 : 0.2); if (Math.abs(hx) + Math.abs(hy) > 6) { hx *= 0.2; hy *= 0.2; } hit(f.id, hx, hy, -1.6, t / 0.5, shU.uHit.value[hits++]);
              if (f.k === F.absorb && t < 0.35) sprites.add(SP.ring, sx, sy, -0.5, 5.5 * (1 - t / 0.35) + 0.5, 0.2, 0, 0, polHue(f.a), 1.8); } break;
          case F.deflect: if (hits < 4 && t < 0.4) hit(f.id, f.x - sx, f.y - sy, -1.4, 0.2 + t, shU.uHit.value[hits++]); break;
          case F.hullHit: { if (t > 0.5) break; const r = rng(f.id); if (t < 0.1) sprites.add(SP.flash, sx, sy, 0, 5, t / 0.1, 0, 0, [2.4, 1.3, 0.7]); for (let i = 0; i < 14; i++) { const q = r() * 6.28, vv = 9 + r() * 24, g = 2.4 * (1 - t / 0.5), t0 = Math.max(0, t - 0.05); lines.add(sx + Math.cos(q) * vv * t0, sy + Math.sin(q) * vv * t0, t0 * 46, sx + Math.cos(q) * vv * t, sy + Math.sin(q) * vv * t, t * 46, 0.02, 0.07, AMBER, 0, g, 0.5); } break; }
          case F.crash: { if (t > 0.7) break; const r = rng(f.id); if (t < 0.1) sprites.add(SP.flash, f.x, f.y, z0, 8 * Math.min(1, f.s), t / 0.1, 0, 0, f.s < 1 ? [0.9, 0.6, 0.35] : [2.2, 1.4, 0.8]); for (let i = 0; i < 26; i++) { const q = r() * 6.28, vv = 12 + r() * 44, u = 10 + r() * 60, g = 2.6 * (1 - t / 0.7), t0 = Math.max(0, t - 0.05); lines.add(sx + Math.cos(q) * vv * t0, sy + Math.sin(q) * vv * t0, u * t0, sx + Math.cos(q) * vv * t, sy + Math.sin(q) * vv * t, u * t, 0.02, 0.09, AMBER, 0, g, 0.5); } break; }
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
          case F.breach: { boom({ ...f, s: f.s * 1.2 } as Fx, t, z0, 1); if (t < 1.1 && !game.on) { const k = t / 1.1; sprites.add(SP.ring, f.x, f.y, z0 - f.vd * t, 10 + 120 * (1 - (1 - k) ** 2), k, 1, 0, [1.4, 1.1, 0.9], 2); } break; }
          case F.coreDeath: {
            const k = clamp(t / 2.6); for (let i = 0; i < 6; i++) { const t2 = t - i * 0.28; if (t2 > 0 && t2 < 2.6) { const r = rng(f.id + i * 13); boom({ ...f, id: f.id + i * 31, x: (r() - 0.5) * 110, y: (r() - 0.5) * 90, s: i === 4 ? 6 : 2 + r() * 1.8 } as Fx, t2, z0, 1); } }
            sprites.add(SP.glow, f.x, f.y, z0, 90 + 200 * k, 0, 0, 0, [2.4, 1.5, 0.7], k * (game.on ? 0.5 : 2.2) * (t < 2.9 ? 1 : 0)); if (t < 1.4 && !game.on) sprites.add(SP.ring, f.x, f.y, z0, 30 + 230 * k, k, 3, 0, [1.8, 1.1, 0.6], 2);
            flashes.push({ x: 0, y: 0, z: z0, g: 6 * (1 - k * 0.5), c: AMBER }); break; }
          case F.giant: {
            if (game.on) { // the whole ship: the middle goes, then along both halves
              for (let i = 0; i < 7; i++) { const r = rng(i * 77 + 5), x = i ? (r() - 0.5) * 4200 : 0, p = atCarrier(x - 1920, i ? (r() - 0.5) * 260 : 0, -1000, u3); game.at("carrier", 9000 + i, i ? 240 + r() * 220 : 900, p[0], p[1], p[2], [0, 0, 0], t - (i ? 0.25 + i * 0.22 : 0), { trails: i ? 4 : 20 }, true); }
              const p = atCarrier(-1920, 0, -1000, u3), g = t < 0.2 ? t / 0.2 : Math.exp(-(t - 0.2) * 2.2); lines.bend = sprites.bend = null; sprites.add(SP.glow, p[0], p[1], p[2], 2600, 0, 0, 0, [3.2, 2.5, 1.7], g * 1.6); lines.bend = sprites.bend = mapped; break;
            }
            // the whole ship goes: far from you, and you see it
            const back: typeof lines.bend = lines.bend; lines.bend = sprites.bend = (x, y, z) => atCarrier(x - 1920, y, z - z0 - 1000, u3); const k = t / 5; const g = t < 0.35 ? t / 0.35 : Math.exp(-(t - 0.35) * 1.5);
            sprites.add(SP.glow, 0, 0, z0, 2600, 0, 0, 0, [3.2, 2.5, 1.7], g * 2.4); sprites.add(SP.star, 0, 0, z0, 900 + 900 * k, 0, 0, 0, [3, 2, 1.1], g * 2);
            for (let i = 0; i < 2; i++) { const u = clamp((t - 0.25 - i * 0.35) / 3.8); if (u > 0 && u < 1) sprites.add(SP.ring, 0, 0, z0, 3600 * (1 - (1 - u) ** 2.4), u, i, i * 0.6, [1.9, 1.35, 1], 1.7); }
            const r = rng(5); for (let i = 0; i < 46; i++) { const q = r() * 6.28, b = Math.acos(r() * 2 - 1), t0 = r() * 0.7, u = (t - 0.2 - t0) / (2.6 + r() * 2), vv = 150 + r() * 620, S0 = 90 + r() * 150, sd = r(); if (u > 0 && u < 1) { const D = (1 - Math.exp(-(t - t0) * 1.1)); sprites.add(SP.fire, Math.sin(b) * Math.cos(q) * vv * D * 1.5, Math.sin(b) * Math.sin(q) * vv * D * 0.8, z0 + Math.cos(b) * vv * D * 1.6, S0 * (0.6 + u), u, sd, q, WHITE); } }
            for (let i = 0; i < 160; i++) { const q = r() * 6.28, b = Math.acos(r() * 2 - 1), vv = 260 + r() * 900, L0 = 1.5 + r() * 2.8; if (t > L0) continue; const D = (x: number) => (1 - Math.exp(-x * 0.8)) * vv * 1.6, d1 = D(t), d0 = D(Math.max(0, t - 0.09)), dx = Math.sin(b) * Math.cos(q), dy = Math.sin(b) * Math.sin(q), dz = Math.cos(b), gg = 3 * (1 - t / L0); lines.add(dx * d0, dy * d0, z0 + dz * d0, dx * d1, dy * d1, z0 + dz * d1, 0.6, 3.2, AMBER, 0, gg, 0.6); }
            lines.bend = sprites.bend = back; break; }
        }
      }

      if (m.mode === 0 || (m.mode === 1 && !m.arena && !m.out)) { const gone = allDead(m); flak(L.d, sx, sy, sec, lines, sprites, flashes, gone); barrage(L.d, sx, sy, 62, lines, sprites, flashes, gone); for (const e of m.e) if (e.k === K.frigate && e.hp > 0) screen(e, m.e.filter((q) => q.par === e.id && q.k === K.turret && q.hp > 0 && !q.s && !q.n), Z(lerp(e.pd, e.d, a)), sx, sy, sec, lines, sprites, flashes); }
      // the fleet's engines
      if (L.d > CLEAR - 1400 && L.d < MOUTH + 500) {
        const bend = lines.bend; lines.bend = sprites.bend = null;
        const sunk = allDead(m); for (let i = 0; i < CRUISERS.length; i++) if (!sunk.has(Nr.reactor(i)) && bare(m, i)) { const c = CRUISERS[i], p = rail.world(c[0] - 7, c[1], c[2], u3), q = 0.7 + 0.3 * Math.sin(sec * 9); if (p[2] < 60) sprites.add(SP.glow, p[0], p[1], p[2], 34 + 7 * q, 0, 0, 0, [1.2, 0.46, 0.12], 1.2 * q); } // a bare reactor
        for (const e of standing(m)) if (e.k === K.clamp) { const n = onCruiserSide(e.id - ST), p = rail.world(n[0], n[1], n[2], u3), q = 0.5 + 0.5 * Math.sin(sec * 5); sprites.add(SP.glow, p[0], p[1], p[2], 9 + 4 * q, 0, 0, 0, [1.4, 0.5, 0.1], 0.5 + 0.9 * q); } // the clamps: a light that beats, so that you see where to shoot
        for (let i = 0; i < CRUISERS.length; i++) if (!sunk.has(Nr.reactor(i))) for (const q of CRUISER_DRIVES) { const c = onCruiser(i, q), p = rail.world(c[0], c[1], c[2], u3); if (p[2] > 60) continue; const x = p[0], y = p[1], z = p[2], w = rail.world(c[0] - q[3] * 9, c[1], c[2], u3), f = 0.9 + 0.1 * Math.sin(sec * 31 + i + q[0]); sprites.add(SP.glow, x, y, z, q[3] * 2.6, 0, 0, 0, [0.7, 0.85, 1.2], 0.9 * f); lines.add(x, y, z, w[0], w[1], w[2], q[3] * 0.85, q[3] * 0.2, [0.45, 0.65, 1.1], 1.1 * f, 0, 0.3); }
        lines.bend = sprites.bend = bend;
      }
      for (const e of m.e) if (e.k === K.gunship && e.hp > 0) { const c = Math.cos(e.yaw), s = Math.sin(e.yaw), x = lerp(e.px, e.x, a), y = lerp(e.py, e.y, a), z = Zi(e.pd, e.d); for (const X of [-8.9, 8.9]) { const p = (l: number) => [x + X * c + l * s, y, z - X * s + l * c], q = p(32), w = p(50 + 3 * Math.sin(sec * 40)); lines.add(q[0], q[1], q[2], w[0], w[1], w[2], 2.6, 0.5, [1, 0.62, 0.3], 1.6, 0, 0.3); sprites.add(SP.glow, q[0], q[1], q[2], 9, 0, 0, 0, [1, 0.62, 0.3], 1); } }

      // the training ground's rings: the next one bright, the one after it faint
      if (m.train && v.cap.theta >= Math.PI) for (let k = 0; k < 3; k++) {
        const i = m.ring + k, q = ringAt(i), n = ringAt(i + RINGS.length - 1), n2 = ringAt(i + 1), h = Math.atan2(n2[0] - n[0], n2[2] - n[2]), c = Math.cos(h), s = Math.sin(h), g = [2.6, 0.7, 0.3][k], col: RGB = k ? [0.45, 0.8, 1] : [0.4, 1, 0.75];
        for (const R of k ? [TRAIN.ring] : [TRAIN.ring, TRAIN.ring * 0.9]) for (let j = 0; j < 40; j++) { const A = (j / 40) * 6.2832 + sec * 0.15, B = A + 0.157, P = (t: number): [number, number, number] => [q[0] + Math.cos(t) * R * c, q[1] + Math.sin(t) * R, L.d - TRAIN.d - q[2] + Math.cos(t) * R * s]; if (R < TRAIN.ring && j % 4 > 1) continue; lines.add(...P(A), ...P(B), 0.35, 0.35, col, g, g, 0.2); }
      }
      // guns about to fire glow, with the colour of what is coming
      for (const e of m.e) {
        const x = lerp(e.px, e.x, a), y = lerp(e.py, e.y, a), z = Zi(e.pd, e.d);
        if (e.k === K.vital && !e.s && e.hp > 0) { const q = 0.7 + 0.3 * Math.sin(sec * 9); sprites.add(SP.glow, x, y, z, 6.5 + 1.5 * q, 0, 0, 0, [1.2, 0.46, 0.12], q); } // a ship's bare heart
        if (e.s > 0 && e.k <= K.turret) { const c = e.pol >= 0 ? polHue(e.pol) : AMBER, k = 1 - e.s / (e.k === K.turret ? 60 : 50); sprites.add(e.pol === 1 ? SP.diamond : SP.orb, x, y, z + 1.5, (e.k === K.node ? 4 : 1.8) * (m.mode === 5 ? 1.5 : 1) * (0.3 + 0.9 * k), 0, 0, sec * 2, c, 0.6 + 1.6 * k); }
      }
      // the ping's echoes: where each thing has been, for as long as a wave has just gone over it (sim/mission/ping.ts)
      if (m.pg.length && m.mode !== 1 && m.mode !== 4) {
        for (const e of m.e) {
          if (e.k === K.core || e.k === K.hatch || e.k === K.vital || e.tr.length < 6 || Math.abs(e.d - m.d) > PING.far) continue;
          const own = m.locks.includes(e.id), c: RGB = own ? [1, 0.35, 0.25] : [0.4, 0.95, 1.1], p = e.tr, n = p.length, big = e.k === K.wasp ? 1.7 : 1; let px0 = 0, py0 = 0, pz0 = 0, g0 = 0;
          for (let i = 0; i < n + 3; i += 3) { // the ribbon, and a mark at every place it was
            const last = i === n, x = last ? lerp(e.px, e.x, a) : p[i], y = last ? lerp(e.py, e.y, a) : p[i + 1], D = last ? lerp(e.pd, e.d, a) : p[i + 2], g = lit(m, x, y, D, a), z = Z(D);
            if (i && Math.max(g, g0) > 0.05) lines.add(px0, py0, pz0, x, y, z, 0.16 * big, 0.2 * big, c, g0 * 1.1, g * 1.1, 0.25);
            if (g > 0.05 && !last && i % 6 === 0) sprites.add(SP.diamond, x, y, z, (0.9 + 0.5 * g) * big, 0, 0, sec * 0.6 + i, c, g * 0.8);
            px0 = x; py0 = y; pz0 = z; g0 = g;
          }
        }
        // and the trace of the one that is gone: it shimmers, wider than an echo of now, and warms as you take hold of it
        if (m.trail && (m.d < MINE.at + 1700 || (m.d > QUIET.at && m.d < MINE.from))) {
          const h = m.scent, c: RGB = [0.45 + 0.75 * h, 0.95 - 0.1 * h, 1.1 - 0.85 * h]; let was: number[] | null = null, g0 = 0;
          TRAIL.forEach((q, i) => {
            const at = rail.world(q.wx, q.y, q.wz, [0, 0, 0]), g = at[2] < 12 && at[2] > -PING.far ? Math.max(litMark(m, q, a), h >= 1 ? 0.45 : 0) * (0.75 + 0.25 * Math.sin(i * 1.7 + sec * 5)) : 0;
            plain(() => { if (was && Math.max(g, g0) > 0.04) { lines.add(was[0], was[1], was[2], at[0], at[1], at[2], 0.3, 0.3, c, g0 * 1.3, g * 1.3, 0.3); } if (g > 0.06 && i % 2 === 0) sprites.add(SP.diamond, at[0], at[1], at[2], 1.7 + 0.8 * g, 0, 0, sec + i, c, g); }); was = at; g0 = g;
          });
        }
      }
      // loading the rail: light gathers at the lance
      // ── drifting, the air condenses over the wings and hangs behind their tips ──
      { const slide = m.gl ? (m.hand[1] > 0 ? Math.abs(Math.sin(m.head - Math.atan2(-m.gv[0], m.gv[1]))) / 0.42 : 0) : (m.sl ?? 0) * Math.abs(m.sb ?? 0) / 0.7, wet = clamp(slide) * (m.mode === 1 ? 0 : 1);
        if (m.arena && wet > 0.05) plain(() => {
          const lie = { yaw: v.ship.yaw, pitch: -v.ship.pitch, roll: v.ship.roll }, [bx, by, bz] = v.wake, W: RGB = v.inside ? [0.5, 0.55, 0.6] : [0.95, 0.97, 1];
          for (const e of [-1, 1]) {
            const tip = toWorld([e * 1.5, 0.05, 0.75], lie), L = 15 * wet; for (let i = 0; i < 6; i++) { const u = i / 6, n = (i + 1) / 6, at = (q: number) => [px + tip[0] + bx * L * q, py + tip[1] + by * L * q, pz + tip[2] + bz * L * q], A = at(u), B = at(n); lines.add(A[0], A[1], A[2], B[0], B[1], B[2], 0.035 + u * 0.09, 0.035 + n * 0.09, W, 0.4 * wet * (1 - u) ** 2, 0.4 * wet * (1 - n) ** 2); }
            for (let i = 0; i < 26; i++) { const q = sec * 3.4 + i / 26, n = Math.floor(q), u = q - n, r = rng(i * 53 + n * 911 + (e > 0 ? 7 : 0)), o = toWorld([e * (0.45 + r() * 1.05), 0.12 + r() * 0.2, -0.35 + r() * 1.1], lie), l = u * u * 7; sprites.add(SP.mist, px + o[0] + bx * l, py + o[1] + by * l, pz + o[2] + bz * l, 0.32 + 0.95 * u, u, r(), r() * 6.28, W, 1, 0.55 * wet * Math.sin(Math.PI * Math.min(1, u * 1.15 + 0.12)) ** 1.2); }
          }
        }); }
      if (m.dwell > 0) plain(() => { const sx = px, sy = py, c = polHue(m.pol), k = clamp(m.dwell / 0.4), r = rng(9); sprites.add(SP.orb, sx, sy - 0.35, -3.2, 0.5 + 1.5 * k + 0.1 * Math.sin(sec * 60), 0, 0, 0, c, 1.4 + k); for (let i = 0; i < 12; i++) { const q = r() * 6.28, u = 1 - ((sec * (1.3 + r()) + r()) % 1), R = u * 4.2; lines.add(sx + Math.cos(q) * R, sy - 0.35 + Math.sin(q) * R, -3.2 + u, sx + Math.cos(q) * R * 0.8, sy - 0.35 + Math.sin(q) * R * 0.8, -3.2 + u * 0.8, 0.02, 0.05, c, 0, 1.6 * (1 - u), 0.3); } });
      // low hull: it smokes and spits

      // ── the way out: it burns ahead of you too, and the fire's sparks overtake you ──
      if (m.mode === 3 || (m.mode === 0 && ablaze(m))) {
        const heat = clamp(1 - (L.d - m.fire) / 330), wide = m.mode === 3 ? 1 : 1 + 1.6 * clamp((m.fire - SAUCER.at - DOCK.from) / 120); // (in the hangar it has room: a front as high as the hall)
        for (let i = 0; i < 70; i++) { const r = rng(i * 91 + 7), q = r() * 6.28, R = 12 + r() * 30, sp = 60 + r() * 130, z = 20 - ((sec * sp + r() * 400) % 400), g = (0.5 + heat) * 1.3; lines.add(Math.cos(q) * R, Math.sin(q) * R * 0.7, z, Math.cos(q) * R, Math.sin(q) * R * 0.7, z - 3 - sp * 0.02, 0.02, 0.09, FIRE, 0, g, 0.4); }
        for (let c = Math.floor(L.d / 90) - 1; c < L.d / 90 + 9; c++) { const r = rng(c * 131 + 5), at = c * 90 + r() * 60, side = r() * 6.28, trig = at - 330 + r() * 230, t = (L.d - trig) / Math.max(90, v.speed), q = rng(c); if (t > 0 && t < 2.4 && at < EXIT - 40) boom({ id: c * 57, k: 1, x: Math.cos(side) * 50, y: Math.sin(side) * 33, d: at, vx: 0, vy: 0, vd: 0, t: 0, s: 0.9 + q() * 0.7, a: 0, b: 0, c: 0 }, t, Z(at), 1); }
        const zf = Z(m.fire); if (game.on) { for (let i = 0; i < 12; i++) { const c = sec * 1.4 + i / 12, n = Math.floor(c), r = rng(i * 71 + n * 977), q = r() * 6.28, R = Math.sqrt(r()) * 46 * wide; game.boom({ id: n * 12 + i + 50000, k: 1, x: Math.cos(q) * R, y: Math.sin(q) * R * 0.68, d: m.fire, vx: 0, vy: 0, vd: v.speed * 0.8, t: 0, s: (1 + r() * 0.5) * wide, a: 0, b: 0, c: 0 }, (c - n) / 1.4, zf - r() * 30, 1); } } else if (zf < 60) for (let i = 0; i < 40; i++) { const r = rng(i + Math.floor(sec * 7) * 0), q = r() * 6.28, R = Math.sqrt(r()) * 52, u = (sec * (0.6 + r() * 0.5) + r()) % 1; sprites.add(SP.fire, Math.cos(q) * R, Math.sin(q) * R * 0.68, zf - r() * 30, 13 + u * 12, u * 0.6, r(), q + u, WHITE); }
      }
      // dust and embers in the chamber
      if (m.mode === 2) for (let i = 0; i < 90; i++) { const r = rng(i * 17 + 1), an = r() * 6.28 + sec * 0.02, R = 40 + r() * 190, y = (r() - 0.5) * 150 + Math.sin(sec * 0.4 + i) * 4, x = Math.sin(an) * R, z = Z(CORE) + Math.cos(an) * R; lines.add(x, y, z, x + 0.9, y + 0.1, z, 0.03, 0.05, AMBER, 0.1, 0.9, 0); }
      // ── the two sheets, out of the rings to the wall ──
      sheets.update(m, a, sec, L.d, m.boss.phase >= 1 && m.boss.phase <= 4 && L.d > TUNNEL_END - 300 && L.d < EXIT && m.mode !== 3);

      const on = m.mode === 1 ? 0 : clamp((m.pw[1] - 0.66) / 0.12) * (m.shield > 0.01 ? 1 : 0) * 0.8 + (m.pw[1] > 0.99 ? 0.9 : 0);
      shield.visible = on > 0 || hits > 0;  shU.uOn.value = on; shU.uT.value = sec; shU.uC.value.setRGB(...polHue(m.pol));
      debris.count = nd; debris.instanceMatrix.needsUpdate = true; debris.visible = nd > 0;
      for (const f of flashes) { const q = mapped(f.x, f.y, f.z); f.x = q[0]; f.y = q[1]; f.z = q[2]; }
      if (m.out) dying(v.air?.k ?? 0);
      lines.end(); sprites.end();
    },
  };
}
