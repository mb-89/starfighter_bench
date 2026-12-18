// stage.ts — what every cue of the choreography stands on.
//
// A cue (fx/cues-*.ts) says "when THIS happens, show THAT". To say it in a few
// lines it needs the same handful of things every time, and they live here:
//   • how close something is to the ship — feedback scales with proximity
//   • camera and screen feedback, already scaled by the player's tuning
//   • where a point of the ship is on the very tick an event fired
//   • which way an enemy was moving when it died (a kill event does not say, and
//     by the time it arrives the enemy is gone from the world)
//   • "…and a beat later, this": a small queue of delayed cues on the sim clock
//
// All of it runs on sim time and seeded randomness, so the same sortie stages
// the same show every time, pauses mid-blast, and crawls in the kill-cam.
import * as THREE from "three";
import type { GameEvent, GameEventKind, World, Vec3 } from "../../world.ts";
import type { Tuning } from "../../tuning.ts";
import type { FrameView } from "../../loop.ts";
import type { RenderCtx } from "../layer.ts";
import type { FxToolbox } from "../fx.ts";
import { blankSprite, type Sprite } from "./sprites.ts";

/** The event a cue answers, by kind. */
export type Ev<K extends GameEventKind> = Extract<GameEvent, { kind: K }>;

/** One cue: what one kind of event looks and feels like. */
export type Cue<K extends GameEventKind> = (ev: Ev<K>) => void;

/** What a file of cues keeps going between events: effects that last as long as a state of the world does. */
export interface Sustained {
  /** Once per frame, after the frame's events: everything here is read off the world, so a rebuilt renderer resumes it. */
  frame(view: FrameView): void;
  reset?(): void;
  dispose?(): void;
}

/** A delayed cue: a position (already carried to where it is by now) and two numbers of its own. */
export type Beat = (x: number, y: number, z: number, a: number, b: number) => void;

export interface Stage {
  readonly ctx: RenderCtx;
  readonly fx: FxToolbox;
  readonly rnd: () => number;
  /** The world and the tuning of the event (or frame) being staged right now. */
  w: World;
  T: Tuning;
  /** A scratch record for fx.emit(): fill every field you care about, the rest are whatever the last cue left. */
  readonly sprite: Sprite;

  /** 1 when (x, y, z) is within `full` units of the ship, falling to 0 at `none`. */
  near(x: number, y: number, z: number, full: number, none: number): number;

  /** Camera shake (trauma, adds up) — scaled by T.fxImpactShake. */
  shake(amount: number): void;
  /** Keep the shake from dropping below `level` (call every frame while something rumbles on). */
  rumble(level: number): void;
  /** Camera recoil — scaled by T.fxImpactShake. */
  kick(back: number, up?: number, roll?: number): void;
  punch(fovDeg: number): void;
  /** Whole-screen flash — scaled by T.fxScreenFlash. */
  flash(color: number, strength: number, life: number): void;
  hurt(strength: number): void;
  /** A ripple across the screen from where this rail-space point appears on it. */
  shock(x: number, y: number, z: number, strength: number): void;

  /** A point of the ship (hardpoints.ts) in rail space as of the event's tick. Returns a shared scratch vector. */
  hardpoint(local: Vec3, side?: number): Vec3;
  /** A ship-local direction (x right, y up, z toward the nose) in rail space: it banks and rolls with the hull. Shared scratch. */
  axis(x: number, y: number, z: number): Vec3;
  /** The velocity of the enemy that is — or a moment ago was — at this point. Shared scratch; undefined when nobody was. */
  velocityAt(x: number, y: number, z: number): Vec3 | undefined;
  /** Is this point on the frigate (which keeps station ahead: what burns on its hull stays on its hull)? */
  onFrigate(z: number): boolean;
  /** A colour `t` of the way from one palette colour to another (sRGB hex in, sRGB hex out). */
  blend(from: number, to: number, t: number): number;

  /** Register a delayed cue once, at start-up; returns its handle for later(). */
  beat(run: Beat): number;
  /**
   * Play a registered beat `delay` sim-seconds from now. With `swept`, its position is
   * carried astern by the world scroll in the meantime (it belongs to the scenery).
   */
  later(delay: number, beat: number, x: number, y: number, z: number, a?: number, b?: number, swept?: boolean): void;

  /** Event phase: an event of this world is about to be staged. */
  begin(w: World, T: Tuning): void;
  /** Frame phase, before any sustained effect: clocks, memory, and the beats that have come due. */
  frame(view: FrameView): void;
  reset(): void;
}

const MEMORY = 96; // enemies remembered from the last frame
const SAME_ENEMY = 14; // an event further than this from every remembered enemy was somebody else's
const FRIGATE_BOW = 16; // anything deeper than this far in front of the frigate's bow face is on its hull
const QUEUE = 64; // delayed cues waiting
const TRAUMA_FADE = 1.25; // the camera's shake decays at this rate (camera.ts): rumble() mirrors it

export function createStage(ctx: RenderCtx): Stage {
  const fx = ctx.fx as FxToolbox;
  const { rig, post } = ctx;

  const point: Vec3 = { x: 0, y: 0, z: 0 };
  const local: Vec3 = { x: 0, y: 0, z: 0 };
  const heading: Vec3 = { x: 0, y: 0, z: 0 };
  const drift: Vec3 = { x: 0, y: 0, z: 0 };
  const projected = new THREE.Vector3();

  // last frame's enemies: x, y, z, vx, vy, vz
  const memory = new Float32Array(MEMORY * 6);
  let remembered = 0;

  // delayed cues: due time, beat, x, y, z, a, b, distance when queued (NaN = not swept)
  const queue = new Float64Array(QUEUE * 8);
  let queued = 0;
  const beats: Beat[] = [];

  let trauma = 0; // our own account of the camera's trauma: every shake goes through here
  let now = 0;

  const stage: Stage = {
    ctx,
    fx,
    rnd: ctx.random,
    w: null as unknown as World, // set by begin() / frame() before any cue runs
    T: null as unknown as Tuning,
    sprite: blankSprite(),

    near(x, y, z, full, none) {
      const s = stage.w.ship.pos;
      const d = Math.hypot(x - s.x, y - s.y, z);
      if (d <= full) return 1;
      if (d >= none) return 0;
      const k = 1 - (d - full) / (none - full);
      return k * k * (3 - 2 * k);
    },

    shake(amount) {
      const a = amount * stage.T.fxImpactShake;
      if (a <= 0) return;
      trauma = Math.min(1, trauma + a);
      rig.shake(a);
    },

    rumble(level) {
      const want = Math.min(1, level * stage.T.fxImpactShake);
      if (want <= trauma) return;
      rig.shake(want - trauma);
      trauma = want;
    },

    kick(back, up = 0, roll = 0) {
      const k = stage.T.fxImpactShake;
      rig.kick(back * k, up * k, roll * k);
    },

    punch(fovDeg) {
      rig.punch(fovDeg * stage.T.fxImpactShake);
    },

    flash(color, strength, life) {
      post.flash(color, strength * stage.T.fxScreenFlash, life);
    },

    hurt(strength) {
      post.hurt(strength);
    },

    shock(x, y, z, strength) {
      projected.set(x, y, -z).project(ctx.camera);
      // behind the lens, or far off to one side: it still arrives, from that edge
      const sx = projected.z > 1 ? 0.5 : Math.min(1.2, Math.max(-0.2, projected.x * 0.5 + 0.5));
      const sy = projected.z > 1 ? 0.5 : Math.min(1.2, Math.max(-0.2, -projected.y * 0.5 + 0.5));
      post.shock(sx, sy, strength);
    },

    hardpoint(local, side = 1) {
      // ctx.pose is the ship as last DRAWN; the event happened where the sim has it now
      const pose = ctx.pose, s = stage.w.ship.pos;
      ctx.shipPoint(local, point, side);
      point.x += s.x - pose.x;
      point.y += s.y - pose.y;
      return point;
    },

    axis(x, y, z) {
      const pose = ctx.pose;
      local.x = x; local.y = y; local.z = z;
      ctx.shipPoint(local, heading);
      heading.x -= pose.x;
      heading.y -= pose.y;
      return heading;
    },

    velocityAt(x, y, z) {
      let best = SAME_ENEMY * SAME_ENEMY;
      let found = false;
      for (let i = 0; i < remembered; i++) {
        const at = i * 6;
        const dx = memory[at] - x, dy = memory[at + 1] - y, dz = memory[at + 2] - z;
        const d = dx * dx + dy * dy + dz * dz;
        if (d < best) {
          best = d;
          found = true;
          drift.x = memory[at + 3]; drift.y = memory[at + 4]; drift.z = memory[at + 5];
        }
      }
      return found ? drift : undefined;
    },

    onFrigate(z) {
      const boss = stage.w.boss;
      return !!boss && z > boss.pos.z - FRIGATE_BOW;
    },

    blend(from, to, t) {
      const k = t <= 0 ? 0 : t >= 1 ? 1 : t;
      const r = (from >> 16) & 255, g = (from >> 8) & 255, b = from & 255;
      return (
        (Math.round(r + (((to >> 16) & 255) - r) * k) << 16) |
        (Math.round(g + (((to >> 8) & 255) - g) * k) << 8) |
        Math.round(b + ((to & 255) - b) * k)
      );
    },

    beat(run) {
      beats.push(run);
      return beats.length - 1;
    },

    later(delay, beat, x, y, z, a = 0, b = 0, swept = false) {
      if (queued >= QUEUE) return; // a finale this crowded will not miss one pop
      const at = queued * 8;
      queued++;
      queue[at] = now + delay;
      queue[at + 1] = beat;
      queue[at + 2] = x; queue[at + 3] = y; queue[at + 4] = z;
      queue[at + 5] = a; queue[at + 6] = b;
      queue[at + 7] = swept ? stage.w.distance : Number.NaN;
    },

    begin(w, T) {
      stage.w = w;
      stage.T = T;
      now = w.time;
    },

    frame(view) {
      const w = view.w;
      stage.w = w;
      stage.T = view.T;
      now = view.simTime;
      trauma = Math.max(0, trauma - TRAUMA_FADE * view.fxDt);

      // the beats that have come due (a beat may queue another: it lands at the end and waits its turn)
      let i = 0;
      while (i < queued) {
        const at = i * 8;
        if (queue[at] > now) { i++; continue; }
        const run = beats[queue[at + 1]];
        const x = queue[at + 2], y = queue[at + 3], a = queue[at + 5], b = queue[at + 6];
        const queuedAt = queue[at + 7];
        const z = queue[at + 4] - (queuedAt === queuedAt ? w.distance - queuedAt : 0);
        queued--;
        queue.copyWithin(at, queued * 8, queued * 8 + 8);
        run(x, y, z, a, b);
      }

      // remember who is where, for the kill events of the next frame
      remembered = Math.min(MEMORY, w.enemies.length);
      for (let k = 0; k < remembered; k++) {
        const e = w.enemies[k];
        const at = k * 6;
        memory[at] = e.pos.x; memory[at + 1] = e.pos.y; memory[at + 2] = e.pos.z;
        memory[at + 3] = e.vel.x; memory[at + 4] = e.vel.y; memory[at + 5] = e.vel.z;
      }
    },

    reset() {
      queued = 0;
      remembered = 0;
      trauma = 0;
    },
  };
  return stage;
}
