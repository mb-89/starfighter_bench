// ─────────────────────────────────────────────────────────────────────────────
// fx.ts — the effects toolbox: sparks, smoke, flashes, shock rings, shards, light.
//
// Every layer may ask for an effect through ctx.fx (the Fx contract in layer.ts);
// this file turns those requests into sprites, shards and light pulses, all on
// fixed-capacity pools built once (fx/sprites.ts, fx/debris.ts, fx/lights.ts).
// Nothing here allocates after start-up, and nothing here knows WHY something
// blew up — that is the choreography's business (events.ts).
//
// TIME. The pools run on the sim clock, so an effect freezes on pause, crawls in
// the kill-cam and repeats exactly in the screenshot tool. The clock is moved
// forward in two places: when the first event of a frame arrives (to that event's
// tick — so a muzzle flash is born on the tick the round left), and once per
// frame in sync().
//
// LOAD. A burst asks for N particles; under a chain reaction it gets fewer.
// `load` counts what was born in the last third of a second, and past a soft
// budget every new burst is thinned — twenty kills at once cost about as much as
// eight. (The pools' ring buffers are the hard cap behind that.)
// ─────────────────────────────────────────────────────────────────────────────

import * as THREE from "three";
import type { GameEvent, World, Vec3 } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import type { FrameView } from "../loop.ts";
import type { Burst, Fx, Layer, RenderCtx } from "./layer.ts";
import { PAL } from "../palette.ts";
import { noiseTexture } from "./fx/noise.ts";
import { createSpritePool, blankSprite, SPARK, GLOW, RING, FIRE, STAR, WORLD, SHIP, RAIL, type Sprite, type SpritePool } from "./fx/sprites.ts";
import { createDebris } from "./fx/debris.ts";
import { createLights } from "./fx/lights.ts";
import { hullMat } from "./materials.ts";

/**
 * What sparks() and smoke() understand beyond the Burst contract. The
 * choreography uses these; any other caller can ignore them.
 */
export interface BurstPlus extends Burst {
  /** WORLD, SHIP or RAIL (fx/sprites.ts). Overrides `world`. */
  anchor?: number;
  /** Start the particles spread through a ball of this radius instead of at one point. */
  spread?: number;
  /** Start them ON that ball and fly them inward: light gathering before a discharge. */
  inward?: boolean;
  /** Stagger the births over this many seconds (a gout, not a pop). */
  stagger?: number;
  /** Sparks: seconds of its own motion each streak covers (default 0.04). */
  stretch?: number;
  /** Smoke: 0..1 (default 0.8). */
  opacity?: number;
  /** Smoke: fraction of its life a puff spends fading in (default 0.12). */
  fadeIn?: number;
  /** Sparks: 0..1, how much of the distance haze they ignore (default 0). */
  pierce?: number;
}

/** The toolbox as our own layers see it: the Fx contract plus a few sharper tools. */
export interface FxToolbox extends Layer, Fx {
  sparks(x: number, y: number, z: number, b: BurstPlus): void;
  smoke(x: number, y: number, z: number, b: BurstPlus): void;
  /** Bring the clock up to this frame. Harmless to repeat: whichever of our layers draws first calls it. */
  sync(view: FrameView): void;
  /** One hand-built sprite straight into a pool, never thinned: trails, and glints that must land on a beat. */
  emit(smoky: boolean, sprite: Sprite): void;
  /**
   * flash() in any frame of reference, `delay` seconds from now. `vel` is the velocity of whatever
   * it sits on, as the sim has it (like Burst.inherit). `star` makes it a four-point glint;
   * `pierce` (0..1) lets it show through the distance haze.
   */
  glint(x: number, y: number, z: number, size: number, color: number, life: number, glow: number, anchor: number, star: boolean, vel?: Vec3, delay?: number, pierce?: number): void;
  /** ring() in any frame of reference, with the same `vel`, `delay` and `pierce`. */
  wave(x: number, y: number, z: number, radius: number, color: number, life: number, glow: number, anchor: number, vel?: Vec3, delay?: number, pierce?: number): void;
  /**
   * explosion() with momentum. `inherit` is the wreck's velocity as the sim has it; `hold`
   * keeps the fire where it is on the rail (on the hull of something that keeps station ahead)
   * instead of letting the world sweep it astern. `reach` is how far the shock front runs when
   * that is not `power`: the ring always shows the true radius of the damage.
   */
  explosion(x: number, y: number, z: number, power: number, tint?: number, inherit?: Vec3, hold?: boolean, reach?: number): void;
  /** One lobe of the same fire, never thinned: for whatever burns on after the blast. `vel` as for glint(). */
  flame(x: number, y: number, z: number, size: number, tint: number, life: number, anchor: number, vel?: Vec3): void;
}

const TAU = Math.PI * 2;
const SOFT_LOAD = 520; // sprites born per ~0.35 s before bursts start to thin
const NO_DRIFT: Vec3 = { x: 0, y: 0, z: 0 };

export function createFx(ctx: RenderCtx): FxToolbox {
  const noise = ctx.own(noiseTexture());
  // smoke first, light on top: a fireball glows through its own soot
  const smoke = createSpritePool(ctx, { capacity: 1024, blend: true, noise, renderOrder: 20 });
  const glow = createSpritePool(ctx, { capacity: 3072, blend: false, noise, renderOrder: 22, minPixels: 1.5 });
  const shards = createDebris(ctx, {
    capacity: 192,
    geometry: new THREE.TetrahedronGeometry(1, 0),
    material: hullMat(0xffffff, { rough: 0.5, metal: 0.45 }),
    drag: 0,
  });
  const lamps = createLights(ctx, 4);

  const rnd = ctx.random;
  const s = blankSprite();
  const c0 = new THREE.Color(), c1 = new THREE.Color();
  const shardColor = new THREE.Color();
  const riding: Vec3 = { x: 0, y: 0, z: 0 };

  let density = 1;
  let load = 0;
  let shipX = 0, shipY = 0, speed = 0;

  const advance = (time: number, v: number, sx: number, sy: number) => {
    speed = v;
    shipX = sx;
    shipY = sy;
    smoke.advance(time, v, sx, sy);
    glow.advance(time, v, sx, sy);
  };

  /** How many of the `count` particles asked for actually get made. */
  const lean = (count: number): number => {
    const want = count * density * (load > SOFT_LOAD ? Math.max(0.3, SOFT_LOAD / load) : 1);
    const n = Math.floor(want);
    return n + (rnd() < want - n ? 1 : 0);
  };

  const burst = (pool: SpritePool, sooty: boolean, x: number, y: number, z: number, b: BurstPlus) => {
    const n = lean(b.count);
    if (n <= 0) return;
    load += n;

    // an orthonormal frame around the cone's axis (a full sphere when there is none)
    let ax = 0, ay = 0, az = 1, ux = 1, uy = 0, uz = 0, vx = 0, vy = 1, vz = 0, cosMin = -1;
    const dir = b.dir;
    if (dir) {
      const len = Math.hypot(dir.x, dir.y, dir.z) || 1;
      ax = dir.x / len; ay = dir.y / len; az = dir.z / len;
      if (Math.abs(ay) < 0.9) { ux = az; uy = 0; uz = -ax; } else { ux = 0; uy = -az; uz = ay; }
      const ul = Math.hypot(ux, uy, uz) || 1;
      ux /= ul; uy /= ul; uz /= ul;
      vx = ay * uz - az * uy; vy = az * ux - ax * uz; vz = ax * uy - ay * ux;
      cosMin = Math.cos(b.cone ?? 0.5);
    }

    const jitter = b.jitter ?? 0.6;
    const drift = b.inherit ?? NO_DRIFT;
    const spread = b.spread ?? 0;
    const stagger = b.stagger ?? 0;
    const glowAt = sooty ? 1 : b.glow ?? 1;
    c0.setHex(b.color);
    c1.setHex(b.fade ?? b.color);
    const cooled = sooty ? 1 : 1 + (glowAt - 1) * 0.2; // embers end dim, not dark
    s.r0 = c0.r * glowAt; s.g0 = c0.g * glowAt; s.b0 = c0.b * glowAt;
    s.r1 = c1.r * cooled; s.g1 = c1.g * cooled; s.b1 = c1.b * cooled;
    s.shape = SPARK;
    s.opacity = b.opacity ?? 0.8;
    s.grow = b.grow ?? 1;
    s.drag = b.drag ?? 0;
    s.stretch = sooty ? 0 : b.stretch ?? 0.04;
    s.aux = sooty ? b.fadeIn ?? 0.12 : 0;
    s.anchor = b.anchor ?? (b.world === false ? SHIP : WORLD);
    s.pierce = sooty ? 0 : b.pierce ?? 0;
    // `inherit` is the source's velocity as the sim has it; the scenery itself is moving under that
    const carry = b.inherit && s.anchor === WORLD ? speed : 0;

    for (let i = 0; i < n; i++) {
      const c = cosMin + (1 - cosMin) * rnd();
      const sn = Math.sqrt(Math.max(0, 1 - c * c));
      const phi = rnd() * TAU;
      const p = Math.cos(phi) * sn, q = Math.sin(phi) * sn;
      const dx = ax * c + ux * p + vx * q, dy = ay * c + uy * p + vy * q, dz = az * c + uz * p + vz * q;
      const sp = b.speed * (1 - jitter * rnd()) * (b.inward ? -1 : 1);
      const off = b.inward ? spread : spread * Math.sqrt(rnd());
      s.x = x + dx * off; s.y = y + dy * off; s.z = z + dz * off;
      s.vx = dx * sp + drift.x; s.vy = dy * sp + drift.y; s.vz = dz * sp + drift.z + carry;
      s.delay = stagger * rnd();
      s.life = b.life * (0.7 + 0.6 * rnd());
      s.size = b.size * (0.75 + 0.5 * rnd());
      s.seed = rnd();
      s.spin = sooty ? (rnd() - 0.5) * 1.6 : 0;
      pool.emit(s);
    }
  };

  /** One sprite of the additive pool, in the scratch record's current colours. */
  const single = (shape: number, x: number, y: number, z: number, size: number, grow: number, life: number, anchor: number, aux: number, vel: Vec3, delay = 0, pierce = 0) => {
    s.x = x; s.y = y; s.z = z;
    s.vx = vel.x; s.vy = vel.y; s.vz = vel.z;
    s.delay = delay;
    s.life = life;
    s.size = size;
    s.grow = grow;
    s.drag = 0;
    s.shape = shape;
    s.seed = rnd();
    s.stretch = 0;
    s.spin = 0;
    s.aux = aux;
    s.anchor = anchor;
    s.pierce = pierce;
    glow.emit(s);
    load += 1;
  };

  const tinted = (color: number, glowAt: number) => {
    c0.setHex(color);
    s.r0 = s.r1 = c0.r * glowAt;
    s.g0 = s.g1 = c0.g * glowAt;
    s.b0 = s.b1 = c0.b * glowAt;
  };

  /** A source's velocity as the sim has it → the same motion in its anchor's own frame (the scenery is moving under the rail). */
  const inFrame = (vel: Vec3 | undefined, anchor: number): Vec3 => {
    if (!vel) return NO_DRIFT;
    if (anchor !== WORLD) return vel;
    riding.x = vel.x; riding.y = vel.y; riding.z = vel.z + speed;
    return riding;
  };

  const glint: FxToolbox["glint"] = (x, y, z, size, color, life, glowAt, anchor, star, vel, delay = 0, pierce = 0) => {
    tinted(color, glowAt);
    // `size` is the radius it swells to; it is born at a little under half of that
    single(star ? STAR : GLOW, x, y, z, size * 0.9, 2.2, life, anchor, 0, inFrame(vel, anchor), delay, pierce);
  };

  const wave: FxToolbox["wave"] = (x, y, z, radius, color, life, glowAt, anchor, vel, delay = 0, pierce = 0) => {
    tinted(color, glowAt);
    // the front keeps a width of a few tenths of a unit however far it travels
    const front = (0.22 + radius * 0.03) / Math.max(radius, 0.01);
    single(RING, x, y, z, radius * 0.16, 12.5, life, anchor, front, inFrame(vel, anchor), delay, pierce);
  };

  const light: Fx["light"] = (x, y, z, color, intensity, range, life, world = true) => {
    lamps.add(x, y, z, color, intensity, range, life, world ? WORLD : SHIP, shipX, shipY);
  };

  /** Shards thrown every way from a point; (vx, vy, vz) is what they all share, in the world's frame. */
  const scatter = (x: number, y: number, z: number, count: number, speedOut: number, size: number, color: number, life: number, vx: number, vy: number, vz: number) => {
    const n = lean(count);
    shardColor.setHex(color);
    for (let i = 0; i < n; i++) {
      const c = rnd() * 2 - 1, phi = rnd() * TAU, sn = Math.sqrt(1 - c * c);
      const sp = speedOut * (0.35 + 0.65 * rnd());
      const big = size * (0.6 + 0.8 * rnd());
      shards.spawn(
        x, y, z,
        Math.cos(phi) * sn * sp + vx, Math.sin(phi) * sn * sp + vy, c * sp + vz,
        // plates and splinters, not pebbles
        big * (0.6 + rnd() * 1.1), big * (0.25 + rnd() * 0.5), big * (0.5 + rnd() * 1.3),
        shardColor, life * (0.7 + 0.6 * rnd()),
      );
    }
  };

  const debris: Fx["debris"] = (x, y, z, count, speedOut, size, color, life, inherit) => {
    if (inherit) scatter(x, y, z, count, speedOut, size, color, life, inherit.x, inherit.y, inherit.z + speed);
    else scatter(x, y, z, count, speedOut, size, color, life, 0, 0, 0);
  };

  // ── the composed fireball ──
  // Reusable recipes: explosion() only rescales them, so a blast allocates nothing.
  const fireball: BurstPlus = { count: 0, speed: 0, life: 0, size: 0, color: 0, jitter: 0.7, drag: 3.2, grow: 1.9, spread: 0 };
  const embers: BurstPlus = { count: 0, speed: 0, life: 0, size: 0, color: 0, jitter: 0.75, drag: 0.9, grow: 0.5, glow: 9, stretch: 0.07 };
  const soot: BurstPlus = { count: 0, speed: 0, life: 0, size: 0, color: 0, jitter: 0.6, drag: 2.2, grow: 2.7, opacity: 0.78, fadeIn: 0.2, spread: 0 };
  const flame = new THREE.Color(), deep = new THREE.Color(), pale = new THREE.Color();
  const carried: Vec3 = { x: 0, y: 0, z: 0 };

  const explosion: FxToolbox["explosion"] = (x, y, z, power, tint = PAL.fire, inherit, hold = false, reach = power) => {
    const p = Math.max(0.5, power);
    const front = Math.max(0.5, reach);
    const anchor = hold ? RAIL : WORLD;
    // what every part of the blast shares, in its anchor's own frame
    carried.x = inherit ? inherit.x : 0;
    carried.y = inherit ? inherit.y : 0;
    carried.z = (inherit ? inherit.z : 0) + (inherit && !hold ? speed : 0);
    flame.setHex(tint);
    // the same hue, cooled: darker and pulled toward red
    deep.setRGB(flame.r * 0.6, flame.g * 0.22, flame.b * 0.25);
    // …and heated: most of the way to white
    pale.copy(flame).lerp(c1.setHex(PAL.fireCore), 0.6);

    lamps.add(x, y, z, pale.getHex(), 2.2, 6 * p + 14, 0.22 + p * 0.012, anchor, shipX, shipY);

    // soot first (drawn under the fire): it shows as the flame burns away
    soot.count = 2 + p * 0.55;
    soot.speed = 0.6 * p;
    soot.spread = 0.2 * p;
    soot.size = 0.55 * p;
    soot.life = 1.1 + p * 0.07;
    soot.color = deep.getHex();
    soot.fade = PAL.smoke;
    soot.inherit = inherit;
    soot.anchor = anchor;
    burst(smoke, true, x, y, z, soot);

    // rolling fire: lobes thrown outward, braking hard, cooling as they go
    fireball.count = 5 + p * 0.9;
    fireball.speed = 1.15 * p;
    fireball.spread = 0.12 * p;
    fireball.size = 0.46 * p;
    fireball.life = 0.34 + p * 0.024;
    burstFire(x, y, z, fireball, anchor);

    // sparks outrun everything
    embers.count = 8 + p * 2.6;
    embers.speed = 10 + p * 4.4;
    embers.size = 0.09 + p * 0.011;
    embers.life = 0.36 + p * 0.02;
    embers.color = pale.getHex();
    embers.fade = tint;
    embers.inherit = inherit;
    embers.anchor = anchor;
    burst(glow, false, x, y, z, embers);

    // the white-hot heart, its glint, and the shock front
    tinted(PAL.fireCore, 7);
    single(GLOW, x, y, z, 0.8 * p, 2.3, 0.09 + p * 0.004, anchor, 0, carried);
    if (p >= 4) {
      tinted(PAL.fireCore, 4);
      single(STAR, x, y, z, 1.4 * p, 2.0, 0.08, anchor, 0, carried);
    }
    // the shock front runs out to exactly `reach`: the ring IS the blast radius
    s.r0 = s.r1 = pale.r * 3.2; s.g0 = s.g1 = pale.g * 3.2; s.b0 = s.b1 = pale.b * 3.2;
    single(RING, x, y, z, front * 0.16, 12.5, 0.24 + front * 0.011, anchor, (0.16 + front * 0.022) / front, carried);

    // wreckage is always the world's: off a hull that keeps station it drifts away at the hull's own pace
    const pace = hold ? speed : 0;
    scatter(x, y, z, 2 + p * 0.45, 6 + p * 2.4, 0.1 + p * 0.022, PAL.rock, 1.3 + p * 0.04, carried.x, carried.y, carried.z + pace);
  };

  /** The fire lobes of a blast: like burst(), but every lobe is a FIRE sprite graded from `flame` down to `deep`. */
  const burstFire = (x: number, y: number, z: number, b: BurstPlus, anchor: number) => {
    const n = lean(b.count);
    load += n;
    const drift = carried;
    const spread = b.spread ?? 0;
    s.shape = FIRE;
    s.grow = b.grow ?? 1;
    s.drag = b.drag ?? 0;
    s.stretch = 0;
    s.aux = 0;
    s.anchor = anchor;
    s.pierce = 0;
    s.delay = 0;
    for (let i = 0; i < n; i++) {
      const c = rnd() * 2 - 1, phi = rnd() * TAU, sn = Math.sqrt(1 - c * c);
      const dx = Math.cos(phi) * sn, dy = Math.sin(phi) * sn, dz = c;
      const sp = b.speed * (1 - (b.jitter ?? 0.6) * rnd());
      const off = spread * Math.sqrt(rnd());
      s.x = x + dx * off; s.y = y + dy * off; s.z = z + dz * off;
      s.vx = dx * sp + drift.x; s.vy = dy * sp + drift.y; s.vz = dz * sp + drift.z;
      s.life = b.life * (0.7 + 0.6 * rnd());
      s.size = b.size * (0.75 + 0.5 * rnd());
      s.seed = rnd();
      s.spin = (rnd() - 0.5) * 2.4;
      const warm = 1.7 + 0.8 * rnd(); // no two lobes quite the same temperature
      s.r0 = flame.r * warm; s.g0 = flame.g * warm; s.b0 = flame.b * warm;
      s.r1 = deep.r * 1.2; s.g1 = deep.g * 1.2; s.b1 = deep.b * 1.2;
      glow.emit(s);
    }
  };

  const flameLobe: FxToolbox["flame"] = (x, y, z, size, tint, life, anchor, vel) => {
    c0.setHex(tint);
    const warm = 1.7 + 0.8 * rnd();
    s.r0 = c0.r * warm; s.g0 = c0.g * warm; s.b0 = c0.b * warm;
    s.r1 = c0.r * 0.72; s.g1 = c0.g * 0.26; s.b1 = c0.b * 0.3;
    single(FIRE, x, y, z, size, 1.9, life, anchor, 0, inFrame(vel, anchor));
  };

  const sync = (view: FrameView) => {
    density = view.T.fxDensity;
    advance(view.simTime, view.w.speed, ctx.pose.x, ctx.pose.y);
  };

  return {
    name: "fx",

    sparks(x, y, z, b) { burst(glow, false, x, y, z, b); },
    smoke(x, y, z, b) { burst(smoke, true, x, y, z, b); },
    flash(x, y, z, size, color, life, glowAt = 3, world = true) { glint(x, y, z, size, color, life, glowAt, world ? WORLD : SHIP, false); },
    ring(x, y, z, radius, color, life, glowAt = 3, world = true) { wave(x, y, z, radius, color, life, glowAt, world ? WORLD : SHIP); },
    light,
    debris,
    explosion,
    flame: flameLobe,
    glint,
    wave,
    emit(smoky, sprite) { (smoky ? smoke : glow).emit(sprite); },

    sync,

    // Something happened on this tick: whatever it spawns is born NOW, beside the ship as the sim has it.
    event(_ev: GameEvent, w: World, T: Tuning) {
      density = T.fxDensity;
      advance(w.time, w.speed, w.ship.pos.x, w.ship.pos.y);
    },

    frame(view) {
      sync(view);
      const dt = view.fxDt;
      load *= Math.exp(-dt / 0.35);
      shards.frame(dt, speed);
      lamps.frame(dt, speed, shipX, shipY);
    },

    reset() {
      smoke.flush();
      glow.flush();
      shards.flush();
      lamps.flush();
      load = 0;
    },

    resize() {
      smoke.resize();
      glow.resize();
    },

    dispose() {
      shards.dispose();
    },
  };
}
