// ─────────────────────────────────────────────────────────────────────────────
// projectiles.ts — everything in flight, drawn from the world as it stands.
//
// Whose shot is whose has to read from colour and shape alone, at any speed:
//   YOURS   gatling   a stream of amber streaks that reddens as the barrels heat
//           artillery one fat, slow, glowing slug dragging smoke: you watch it go
//           rockets   a white body that drops off the rail, lights, and leaves a
//                     fat trail hanging in the world behind it
//   THEIRS  bolts     magenta darts · orbs: slow violet spheres with a halo
//           (a shot you batted back turns cyan: it is yours now)
//           the lance a thread of light that finds you, steadies — and becomes a
//                     beam exactly as wide as the damage it does
// …and what the ship itself leaves behind: exhaust from both nozzles, vapour off
// the wingtips in a hard bank or a roll.
//
// Nothing here is remembered between frames except the trails (which ARE memory:
// smoke already laid, the ribbon behind the engines). Rounds, bolts and the lance
// are rebuilt from world state every frame and interpolated with view.alpha, so
// a paused frame shows them frozen and a rebuilt renderer shows them at once.
//
// Draw calls: streaks, round bodies, the lance, the ribbons — each only while it
// has something to show. Trail smoke goes through the toolbox's own smoke pool.
// ─────────────────────────────────────────────────────────────────────────────

import * as THREE from "three";
import type { Vec3 } from "../world.ts";
import type { Layer, RenderCtx } from "./layer.ts";
import { lerp } from "./layer.ts";
import type { FxToolbox } from "./fx.ts";
import { PAL } from "../palette.ts";
import { HARDPOINTS } from "../hardpoints.ts";
import { blankSprite, SPARK, WORLD } from "./fx/sprites.ts";
import { createStreaks, TRACER, DART, ORB, SOFT, FLAME, COLLAR, SHEATH } from "./fx/streaks.ts";
import { createRounds } from "./fx/rounds.ts";
import { createBeam } from "./fx/beam.ts";
import { createRibbons } from "./fx/ribbons.ts";
import { noiseTexture } from "./fx/noise.ts";

// ── how things look in flight ──
const TRACER_GLOW = 9;
/** One round in every few is a bright one: the rhythm that makes a row of rounds read as a belt being fed. */
const BRIGHT_ROUND = 0.7;
/** Every round drags a soft glow longer than the gap to the round behind it: that is what makes it ONE stream. */
const STREAM = { reach: 2.1, width: 2.3, glow: 0.17 };
const SHELL = { radius: 0.42, length: 1.9, slug: 1.25, tail: 4.2, halo: 6.0, glow: 7, base: 1.7 };
const SHELL_WAKE_EVERY = 1 / 70; // seconds of flight between smoke puffs
const ROCKET = { radius: 0.24, length: 2.1, flame: 5.2, flameWidth: 1.0, halo: 3.6, glow: 6.5 };
const ROCKET_SMOKE_EVERY = 1 / 110;
const BOLT = { width: 1.25, glow: 5, halo: 4.2, haloGlow: 0.9, stretch: 0.045, shortest: 3, longest: 7.5 };
const ORB_GLOW = 3.6;
/** The lance carries on this far behind the ship's plane before it thins away. */
const LANCE_BEHIND = 13;
const LANCE_AFTERGLOW = 0.32; // seconds the dying beam takes to collapse

// ── trails ──
const ENGINE_L = 0, ENGINE_R = 1, WING_L = 2, WING_R = 3;
const EXHAUST_SPAN = 0.05; // seconds of exhaust shown at cruise…
const EXHAUST_BOOST = 0.085; // …more at full boost…
const EXHAUST_BRAKE = 0.03; // …less at full brake
/**
 * Wingtip vapour. `reach`: world units of it behind each tip — a corkscrew in a roll, and never back as far as the lens.
 * `from` … `full`: the bank (rad) at which a turn starts to pull it, and pulls all it can; `turn`: how much that is, next to a roll's 1.
 */
const VAPOUR = { reach: 9, from: 0.36, full: 0.66, turn: 0.8 };

/** A repeatable 0..1 from an entity id: every round flickers its own way, the same way in every screenshot. */
function hash(id: number): number {
  return (Math.imul(id, 0x9e3779b1) >>> 0) / 4294967296;
}

export function createProjectiles(ctx: RenderCtx): Layer {
  const fx = ctx.fx as FxToolbox;
  const rnd = ctx.random;

  const streaks = createStreaks(ctx, 256, 24);
  const rounds = createRounds(ctx, 12);
  const beam = createBeam(ctx, ctx.own(noiseTexture()), PAL.fireCore, PAL.beam, 26);
  const ribbons = createRibbons(ctx, [
    { width: 0.5, widthEnd: 0.28, push: 26, color: PAL.engineHot, glow: 3.0, colorEnd: PAL.engine, glowEnd: 1.4 },
    { width: 0.5, widthEnd: 0.28, push: 26, color: PAL.engineHot, glow: 3.0, colorEnd: PAL.engine, glowEnd: 1.4 },
    { width: 0.1, widthEnd: 0.5, push: 0, color: PAL.hull, glow: 1.5, colorEnd: PAL.dust, glowEnd: 0.7 },
    { width: 0.1, widthEnd: 0.5, push: 0, color: PAL.hull, glow: 1.5, colorEnd: PAL.dust, glowEnd: 0.7 },
  ], 18);

  // palette, linear
  const cTracer = new THREE.Color(PAL.tracer), cTracerHot = new THREE.Color(PAL.tracerHot);
  const cShell = new THREE.Color(PAL.shell);
  const cFlame = new THREE.Color(PAL.rocketFlame);
  const cBolt = new THREE.Color(PAL.bolt), cOrb = new THREE.Color(PAL.orb), cBack = new THREE.Color(PAL.deflected);
  const cBeam = new THREE.Color(PAL.beam), cCore = new THREE.Color(PAL.core);
  const cSlug = new THREE.Color(PAL.slug), cRocket = new THREE.Color(PAL.hull);
  const cSmoke = new THREE.Color(PAL.rocketSmoke), cSoot = new THREE.Color(PAL.smoke);
  const cLit = new THREE.Color(PAL.rocketSmoke).lerp(cFlame, 0.45); // smoke right behind a flame is lit by it
  const cWake = new THREE.Color(PAL.smoke).lerp(cShell, 0.35); // the shell's wake: soot, still warm
  const mix = new THREE.Color();

  const puff = blankSprite();
  const nozzle: Vec3 = { x: 0, y: 0, z: 0 };

  /**
   * Smoke laid along a round's path since the last frame, one puff per `every` seconds of its flight.
   * (Each is placed where the round WAS at that moment, then carried astern as far as the world has moved since.)
   */
  const layTrail = (
    x: number, y: number, z: number, vx: number, vy: number, vz: number,
    age: number, dt: number, every: number, speed: number, back: number,
    size: number, grow: number, life: number, opacity: number, from: THREE.Color, to: THREE.Color,
  ) => {
    if (dt <= 0) return;
    const first = Math.floor((age - dt) / every) + 1, last = Math.floor(age / every);
    const inv = 1 / Math.max(1, Math.hypot(vx, vy, vz));
    for (let n = first; n <= last; n++) {
      const ago = age - n * every;
      puff.x = x - (vx + vx * inv * back) * ago + (rnd() - 0.5) * size * 0.8;
      puff.y = y - (vy + vy * inv * back) * ago + (rnd() - 0.5) * size * 0.8;
      puff.z = z - (vz + vz * inv * back) * ago - speed * ago;
      // thrown back out of the nozzle, then left to the world
      puff.vx = -vx * inv * back + (rnd() - 0.5) * 2.4;
      puff.vy = -vy * inv * back + (rnd() - 0.5) * 2.4;
      puff.vz = -vz * inv * back;
      puff.delay = 0;
      puff.life = life * (0.75 + 0.5 * rnd());
      puff.size = size * (0.6 + 0.8 * rnd()); // no two puffs alike: a trail, not a string of beads
      puff.grow = grow;
      puff.drag = 3;
      puff.r0 = from.r; puff.g0 = from.g; puff.b0 = from.b;
      puff.r1 = to.r; puff.g1 = to.g; puff.b1 = to.b;
      puff.opacity = opacity;
      puff.seed = rnd();
      puff.stretch = 0;
      puff.spin = (rnd() - 0.5) * 1.4;
      puff.aux = 0.08;
      puff.anchor = WORLD;
      fx.emit(true, puff);
    }
  };

  /** One hot crumb shed by the shell: it falls behind and dies. */
  const shed = (x: number, y: number, z: number) => {
    puff.x = x; puff.y = y; puff.z = z;
    puff.vx = (rnd() - 0.5) * 9; puff.vy = (rnd() - 0.5) * 9; puff.vz = 30 + rnd() * 30;
    puff.delay = 0;
    puff.life = 0.25 + rnd() * 0.25;
    puff.size = 0.16;
    puff.grow = 0.4;
    puff.drag = 1.5;
    puff.r0 = cShell.r * 8; puff.g0 = cShell.g * 8; puff.b0 = cShell.b * 8;
    puff.r1 = cShell.r * 2; puff.g1 = cShell.g * 0.8; puff.b1 = cShell.b * 0.5;
    puff.shape = SPARK;
    puff.seed = rnd();
    puff.stretch = 0.05;
    puff.spin = 0;
    puff.aux = 0;
    puff.anchor = WORLD;
    fx.emit(false, puff);
  };

  return {
    name: "projectiles",

    reset() {
      ribbons.flush();
      beam.hide();
      streaks.begin(0);
      streaks.end();
      rounds.begin();
      rounds.end();
    },

    resize() {
      streaks.resize();
    },

    dispose() {
      rounds.dispose();
    },

    frame(view) {
      const { w, T, alpha: a } = view;
      const t = view.simTime, dt = view.fxDt;
      const behind = (1 - a) / view.simHz; // how far before the latest tick this frame is drawn
      fx.sync(view);

      streaks.begin(t);
      rounds.begin();

      // ── the ship's own fire ──
      for (const p of w.projectiles) {
        const x = lerp(p.prev.x, p.pos.x, a), y = lerp(p.prev.y, p.pos.y, a), z = lerp(p.prev.z, p.pos.z, a);
        const v = p.vel;
        const pace = Math.hypot(v.x, v.y, v.z) || 1;
        const ux = v.x / pace, uy = v.y / pace, uz = v.z / pace;
        const age = Math.max(0, p.age - behind);
        const own = hash(p.id);

        if (p.kind === "gatling") {
          // never longer than the distance it has flown: no streak pokes back through the muzzle
          const flown = age * pace + 1.2;
          const len = Math.min(T.tracerLength, flown);
          mix.copy(cTracer).lerp(cTracerHot, Math.min(1, p.heat * p.heat * 1.15));
          const glow = TRACER_GLOW * (own > BRIGHT_ROUND ? 1.6 : 0.8 + 0.4 * own);
          streaks.add(TRACER, x, y, z, -ux * len, -uy * len, -uz * len, T.tracerWidth * (0.9 + 0.35 * own), mix.r * glow, mix.g * glow, mix.b * glow, own);
          const reach = Math.min((pace / Math.max(1, T.gatlingFireRate)) * STREAM.reach, flown);
          const soft = TRACER_GLOW * STREAM.glow;
          streaks.add(SHEATH, x, y, z, -ux * reach, -uy * reach, -uz * reach, T.tracerWidth * STREAM.width, mix.r * soft, mix.g * soft, mix.b * soft, own);
        } else if (p.kind === "artillery") {
          const shimmer = 0.88 + 0.12 * Math.sin(t * 47 + own * 9) * Math.sin(t * 29 + own * 5);
          const tail = Math.min(SHELL.tail, age * pace + 0.5);
          // the slug is dark and heavy; what you follow is its base, burning (you are always looking at it from behind)
          const bx = x - ux * (SHELL.length * 0.5 + 0.3), by = y - uy * (SHELL.length * 0.5 + 0.3), bz = z - uz * (SHELL.length * 0.5 + 0.3);
          const heat = 7.5 * shimmer;
          rounds.add(x, y, z, ux, uy, uz, SHELL.radius, SHELL.length, cSlug);
          streaks.add(TRACER, bx, by, bz, -ux * tail, -uy * tail, -uz * tail, SHELL.slug, cShell.r * SHELL.glow, cShell.g * SHELL.glow, cShell.b * SHELL.glow, own);
          streaks.add(SOFT, bx, by, bz, 0, 0, 0, SHELL.base * shimmer, heat, heat * 0.86, heat * 0.6, own);
          streaks.add(SOFT, x, y, z, 0, 0, 0, SHELL.halo * shimmer, cShell.r * 1.5, cShell.g * 1.5, cShell.b * 1.5, own);
          layTrail(bx, by, bz, v.x, v.y, v.z, age, dt, SHELL_WAKE_EVERY, w.speed, 10, 0.9, 2.6, 0.5, 0.36, cWake, cSoot);
          if (dt > 0 && rnd() < dt * 38) shed(bx, by, bz);
        } else {
          rounds.add(x, y, z, ux, uy, uz, ROCKET.radius, ROCKET.length, cRocket);
          const lit = age - T.rocketArmTime;
          if (lit > 0) {
            // the motor catches with a cough, then settles into a hard steady flame
            const cough = 1 + 1.4 * Math.exp(-lit * 26);
            const flick = 0.85 + 0.15 * Math.sin(t * 83 + own * 11);
            const tx = x - ux * ROCKET.length * 0.5, ty = y - uy * ROCKET.length * 0.5, tz = z - uz * ROCKET.length * 0.5;
            const len = ROCKET.flame * flick * Math.min(1, lit * 14);
            const glow = ROCKET.glow * cough;
            streaks.add(FLAME, tx, ty, tz, -ux * len, -uy * len, -uz * len, ROCKET.flameWidth * cough, cFlame.r * glow, cFlame.g * glow, cFlame.b * glow, own);
            streaks.add(SOFT, tx, ty, tz, 0, 0, 0, ROCKET.halo * cough * flick, cFlame.r * 2, cFlame.g * 2, cFlame.b * 2, own);
            layTrail(tx, ty, tz, v.x, v.y, v.z, lit, Math.min(dt, lit), ROCKET_SMOKE_EVERY, w.speed, 14, 1.15, 3.3, 1.5, 0.62, cLit, cSmoke);
          }
        }
      }

      // ── theirs ──
      for (const b of w.bolts) {
        const x = lerp(b.prev.x, b.pos.x, a), y = lerp(b.prev.y, b.pos.y, a), z = lerp(b.prev.z, b.pos.z, a);
        const own = hash(b.id);
        const c = b.deflected ? cBack : b.kind === "orb" ? cOrb : cBolt;
        if (b.kind === "orb") {
          // the ball fills the collision radius; the halo reaches well past it
          streaks.add(ORB, x, y, z, 0, 0, 0, b.radius * 4.6, c.r * ORB_GLOW, c.g * ORB_GLOW, c.b * ORB_GLOW, own);
        } else {
          const v = b.vel;
          const pace = Math.hypot(v.x, v.y, v.z) || 1;
          const len = Math.min(BOLT.longest, Math.max(BOLT.shortest, pace * BOLT.stretch));
          streaks.add(DART, x, y, z, (-v.x / pace) * len, (-v.y / pace) * len, (-v.z / pace) * len, BOLT.width * (b.radius / 0.8), c.r * BOLT.glow, c.g * BOLT.glow, c.b * BOLT.glow, own);
          streaks.add(SOFT, x, y, z, 0, 0, 0, BOLT.halo, c.r * BOLT.haloGlow, c.g * BOLT.haloGlow, c.b * BOLT.haloGlow, own);
        }
      }

      // ── the lance ──
      const boss = w.boss;
      const charging = !!boss && !boss.beamOn && boss.beamCharge > 0;
      const dying = !!boss && !boss.beamOn && boss.state === "core" && boss.beat === "venting" && boss.beatT < LANCE_AFTERGLOW;
      if (boss && (boss.beamOn || charging || dying)) {
        const ax = lerp(boss.prev.x, boss.pos.x, a), ay = lerp(boss.prev.y, boss.pos.y, a), az = lerp(boss.prev.z, boss.pos.z, a);
        const px = lerp(boss.prevBeamX, boss.beamX, a), py = lerp(boss.prevBeamY, boss.beamY, a);
        // through the ship's plane and on past it
        const reach = (az + LANCE_BEHIND) / Math.max(az, 1);
        const bx = ax + (px - ax) * reach, by = ay + (py - ay) * reach, bz = -LANCE_BEHIND;
        const flick = 0.9 + 0.1 * Math.sin(t * 71);

        if (boss.beamOn) {
          // it arrives wider than it stays: the first instant overshoots
          const burst = 1 + 0.45 * Math.exp(-boss.beatT * 10);
          beam.show(ax, ay, az, bx, by, bz, T.bossBeamRadius, flick * burst, 1, 1, t);
          streaks.add(SOFT, ax, ay, az, 0, 0, 0, T.bossBeamRadius * 9 * burst, cBeam.r * 5, cBeam.g * 5, cBeam.b * 5, 0);
          streaks.add(SOFT, ax, ay, az, 0, 0, 0, T.bossBeamRadius * 3.5, 9, 8.4, 7.4, 0);
          streaks.add(COLLAR, px, py, 0, 0, 0, 0, T.bossBeamRadius * 2 / 0.9, cBeam.r * 3 * flick, cBeam.g * 3 * flick, cBeam.b * 3 * flick, 0);
        } else if (charging) {
          const k = boss.beamCharge;
          const locked = boss.beamLocked ? 1 : 0;
          beam.show(ax, ay, az, bx, by, bz, 0.1 + 0.26 * k + 0.1 * locked, 0.4 + 0.6 * k, 0, locked, t);
          // light gathers at the aperture…
          const swell = (0.25 + 0.75 * k * k) * (0.85 + 0.15 * Math.sin(t * 38));
          streaks.add(SOFT, ax, ay, az, 0, 0, 0, 5 + 22 * swell, cCore.r * 3.5 * swell, cCore.g * 3.5 * swell, cCore.b * 3.5 * swell, 0);
          streaks.add(SOFT, ax, ay, az, 0, 0, 0, 2 + 6 * swell, 7 * swell, 6.4 * swell, 5.6 * swell, 0);
          // …and a circle closes on where the cut will cross the ship's plane: the beam will be exactly this wide
          const closing = 1 + 1.8 * (1 - k) * (1 - k);
          const tell = (0.8 + 2.2 * k) * (locked ? 1.6 : 0.6 + 0.4 * Math.sin(t * 61));
          streaks.add(COLLAR, px, py, 0, 0, 0, 0, T.bossBeamRadius * 2 / 0.9 * closing, cBeam.r * tell, cBeam.g * tell, cBeam.b * tell, 0);
        } else {
          // cut off: what is left of the beam collapses to a thread and is gone
          const k = 1 - boss.beatT / LANCE_AFTERGLOW;
          beam.show(ax, ay, az, bx, by, bz, T.bossBeamRadius * (0.15 + 0.85 * k * k), k * k, 1, 1, t);
          streaks.add(SOFT, ax, ay, az, 0, 0, 0, T.bossBeamRadius * 6 * k, cBeam.r * 4 * k, cBeam.g * 4 * k, cBeam.b * 4 * k, 0);
        }
      } else {
        beam.hide();
      }

      streaks.end();
      rounds.end();

      // ── what the ship leaves behind ──
      const pose = ctx.pose;
      const boost = Math.max(0, pose.thrust), brake = Math.max(0, -pose.thrust);
      const burn = pose.alive ? 0.55 + 0.45 * boost - 0.35 * brake : 0;
      const span = Math.max(0.01, (EXHAUST_SPAN + EXHAUST_BOOST * boost - EXHAUST_BRAKE * brake) * T.exhaustLength);
      // vapour: a hard bank pulls a little, a barrel roll pulls a lot
      const bank = Math.abs(w.ship.bank);
      const turning = Math.min(1, Math.max(0, (bank - VAPOUR.from) / (VAPOUR.full - VAPOUR.from))) * VAPOUR.turn;
      const pull = pose.alive ? Math.max(w.ship.rolling ? 1 : 0, turning) : 0;
      const vapour = VAPOUR.reach / Math.max(1, w.speed);

      ribbons.advance(t, dt, w.speed);
      ctx.shipPoint(HARDPOINTS.engine, nozzle, -1);
      ribbons.feed(ENGINE_L, nozzle.x, nozzle.y, nozzle.z, burn, span);
      ctx.shipPoint(HARDPOINTS.engine, nozzle, 1);
      ribbons.feed(ENGINE_R, nozzle.x, nozzle.y, nozzle.z, burn, span);
      ctx.shipPoint(HARDPOINTS.wingtip, nozzle, -1);
      ribbons.feed(WING_L, nozzle.x, nozzle.y, nozzle.z, pull, vapour);
      ctx.shipPoint(HARDPOINTS.wingtip, nozzle, 1);
      ribbons.feed(WING_R, nozzle.x, nozzle.y, nozzle.z, pull, vapour);
      if (view.draw) ribbons.build();
    },
  };
}
