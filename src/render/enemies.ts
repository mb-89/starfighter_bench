// ─────────────────────────────────────────────────────────────────────────────
// enemies.ts — the drone roster, instanced: per kind ONE lit hull and ONE glow
// mesh (models/drones.ts), however many are on screen.
//
// What makes them read is body language, and all of it comes from world state:
//   dart      flies along its velocity and banks into its weave. One that carries
//             a bolt (e.burst > 0) flares its eye before it looses it; one that
//             dives (e.burst < 0) strobes its wing edges once it has peeled off
//   striker   holds its nose on you; its cannons charge up as e.fireCd runs out
//             and blaze while e.burst > 0 — you see the burst coming
//   mine      tumbles slowly around a pulsing heart; blinks frantically once
//             e.fuse is lit
//   gunship   sits heavy and level; its gallery charges as e.fireCd runs out and
//             flares as the fan leaves. As e.hp falls it lists, its lights
//             stutter and its seams start to leak
// A drone at speed — arriving, peeling away — flies nose-first with its guns cold.
// Every drone pops in over its first quarter second and burns white-hot while
// e.hitFlash > 0. Its lights are turned up with range, so far down the rail a
// drone is still a point of light in its own pattern before it is a shape.
// Turrets, the core and the armour plates are the frigate's.
// ─────────────────────────────────────────────────────────────────────────────

import * as THREE from "three";
import type { Layer, RenderCtx } from "./layer.ts";
import { lerp } from "./layer.ts";
import { buildDrone, DRONE_KINDS, type DroneKind } from "./models/drones.ts";
import { swarmGlow, swarmHull } from "./models/live.ts";
import { clamp01, popIn } from "./models/motion.ts";

/** Instances per kind (the sortie never fields more; extra drones are simply not drawn). */
const MAX = 64;
const TAU = Math.PI * 2;
/** Lights gain 1 + z² / REACH_RANGE with range, up to 1 + REACH_MOST: a far drone covers few pixels and has to make them count. */
const REACH_RANGE = 20000;
const REACH_MOST = 2.5;
/** Seconds a drone takes to snap into existence. */
const POP_TIME = 0.25;
/** A gunship winds up this much longer than a striker (× T.droneTell). */
const HEAVY_TELL = 1.2;

interface Squad {
  hull: THREE.InstancedMesh;
  glow: THREE.InstancedMesh;
  flash: THREE.InstancedBufferAttribute; // hull: white-hot 0..1
  gains: THREE.InstancedBufferAttribute; // glow: channels 0..2 + flash
  count: number;
}

export function createEnemies(ctx: RenderCtx): Layer {
  const hullMaterial = ctx.own(swarmHull({ rough: 0.5, metal: 0.55 }));
  const glowMaterial = ctx.own(swarmGlow());

  const squads = {} as Record<DroneKind, Squad>;
  for (const kind of DRONE_KINDS) {
    const model = buildDrone(kind);
    const flash = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1);
    const gains = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
    flash.setUsage(THREE.DynamicDrawUsage);
    gains.setUsage(THREE.DynamicDrawUsage);
    model.hull.setAttribute("flash", flash);
    model.glow.setAttribute("gains", gains);
    const hull = ctx.own(new THREE.InstancedMesh(ctx.own(model.hull), hullMaterial, MAX));
    const glow = ctx.own(new THREE.InstancedMesh(ctx.own(model.glow), glowMaterial, MAX));
    glow.instanceMatrix = hull.instanceMatrix; // one transform buffer for both meshes
    hull.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    hull.setColorAt(0, white); // allocates the per-instance tint
    hull.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    hull.frustumCulled = glow.frustumCulled = false;
    hull.count = glow.count = 0;
    ctx.scene.add(hull, glow);
    squads[kind] = { hull, glow, flash, gains, count: 0 };
  }

  // scratch
  const position = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const toPlayer = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  const right = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const facing = new THREE.Quaternion();
  const twist = new THREE.Quaternion();
  const look = new THREE.Matrix4();
  const matrix = new THREE.Matrix4();
  const euler = new THREE.Euler();
  const tint = new THREE.Color();

  /** Point the model's nose along `forward`, wings level. */
  const aim = () => {
    look.lookAt(ORIGIN, forward, UP);
    facing.setFromRotationMatrix(look);
  };

  /** Roll about the nose (+ = left wing down), no further than `most` either way. */
  const bank = (roll: number, most: number) => {
    facing.multiply(twist.setFromAxisAngle(NOSE, -Math.max(-most, Math.min(most, roll))));
  };

  /** How hard the drone is sliding toward its own right: what it banks into. */
  const slip = () => right.set(1, 0, 0).applyQuaternion(facing).dot(velocity);

  return {
    name: "enemies",

    frame(view) {
      const { w, T, alpha: a } = view;
      const t = view.simTime;
      const pose = ctx.pose;
      const tell = Math.max(0.05, T.droneTell);
      for (const kind of DRONE_KINDS) squads[kind].count = 0;

      for (const e of w.enemies) {
        const squad = squads[e.kind as DroneKind];
        if (!squad || !e.alive || squad.count >= MAX) continue;
        const i = squad.count++;

        position.set(lerp(e.prev.x, e.pos.x, a), lerp(e.prev.y, e.pos.y, a), -lerp(e.prev.z, e.pos.z, a));
        toPlayer.set(pose.x - position.x, pose.y - position.y, -position.z).normalize();
        velocity.set(e.vel.x, e.vel.y, -e.vel.z);
        const speed = velocity.length();
        // a hit flares white and falls away fast (cubed): under a gatling's 26 rounds a second the hull
        // flickers between hot and half-lit instead of sitting solid white, and the sparks stay visible
        const heat = clamp01(e.hitFlash / 0.1);
        const hit = heat * heat * heat;
        let g0 = 1, g1 = 1, g2 = 1, shade = 1;

        switch (e.kind as DroneKind) {
          case "dart": {
            // a dart goes where it points: nose along the velocity, wings banked into the weave
            if (speed > 4) forward.copy(velocity).divideScalar(speed);
            else forward.copy(toPlayer);
            aim();
            // its nose is already on its velocity, so the slide it leans into is the one across the rail
            bank(Math.sign(forward.z) * velocity.x * 0.055, 1.1);
            g0 = 4.2 + 1.3 * Math.sin(t * 9 + e.seed * TAU);
            g1 = 3.2;
            g2 = 1.6;
            if (e.burst > 0) {
              // it carries a bolt, and looses it once in range: the eye flares over the last beat before that
              const toRange = (e.pos.z - T.dartFireZ) / Math.max(1, -e.vel.z);
              const charge = clamp01(1 - Math.max(e.fireCd, toRange) / (tell * 0.5));
              g0 += charge * charge * 9;
            } else if (e.burst < 0 && e.pos.z < T.dartDiveZ) {
              // it has left the formation and is coming straight for you
              g2 = Math.sin(t * 44) > 0 ? 9 : 0.6;
            }
            break;
          }
          case "striker": {
            const parked = 1 - headOn(forward, toPlayer, velocity, speed);
            aim();
            bank(-slip() * 0.03, 0.7);
            // the tell: cannons ramp over the last beat before a burst, and blaze through it
            const charge = e.burst > 0 ? 1 : clamp01(1 - e.fireCd / tell) * parked;
            g0 = e.burst > 0 ? 13 + 4 * Math.sin(t * 60) : 0.5 + charge * charge * 7;
            g1 = 2.8;
            g2 = 2.2 + charge * 3;
            break;
          }
          case "mine": {
            // no nose: a slow tumble, each mine about its own axis
            const s = e.seed * TAU;
            facing.setFromEuler(euler.set(t * 0.31 + s, t * 0.23 + s * 2.3, s * 4.1));
            const armed = e.fuse > 0;
            const beat = armed ? Math.sin(t * 58) > 0 ? 1 : 0.15 : 0.5 + 0.5 * Math.sin(t * 2.6 + s);
            g0 = armed ? 3 + beat * 9 : 1.6 + beat * beat * 2.6;
            g1 = armed ? beat * 10 : 0.5 + beat * 1.2;
            g2 = 1;
            break;
          }
          case "gunship": {
            const parked = 1 - headOn(forward, toPlayer, velocity, speed);
            const wound = clamp01(1 - e.hp / Math.max(1, e.maxHp));
            // a hurt gunship lists to one side and shudders
            const list = (e.seed < 0.5 ? -1 : 1) * wound * wound * 0.42 + wound * 0.05 * Math.sin(t * 31 + e.seed * 9);
            aim();
            bank(list - slip() * 0.012, 0.7);
            const stutter = wound > 0.3 && Math.sin(t * 37 + e.seed * 40) * Math.sin(t * 13.7 + e.seed * 11) > 0.55 - wound ? 0.12 : 1;
            // the gallery charges as the next fan comes due, and flares white as it leaves
            // (for a gunship e.burst counts the fans it has fired: fireCd was reset as the last one left)
            const charge = clamp01(1 - e.fireCd / (tell * HEAVY_TELL)) * parked;
            const fired = e.burst > 0 ? Math.exp(-Math.max(0, T.gunshipFireEvery - e.fireCd) * 6) : 0;
            g0 = (0.6 + charge * charge * 7 + fired * 12) * stutter;
            g1 = 2.6 * (1 - wound * 0.5) * stutter;
            g2 = wound * wound * (5 + 4 * Math.sin(t * 23 + e.seed * 7));
            shade = 1 - wound * 0.45;
            break;
          }
        }

        scale.setScalar(e.radius * popIn(e.age / POP_TIME));
        matrix.compose(position, facing, scale);
        squad.hull.setMatrixAt(i, matrix);
        squad.hull.setColorAt(i, tint.setScalar(shade));
        squad.flash.array[i] = hit;
        const reach = (1 + Math.min(REACH_MOST, (position.z * position.z) / REACH_RANGE)) * T.droneGlow;
        const o = i * 4;
        squad.gains.array[o] = g0 * reach;
        squad.gains.array[o + 1] = g1 * reach;
        squad.gains.array[o + 2] = g2 * reach;
        squad.gains.array[o + 3] = hit;
      }

      for (const kind of DRONE_KINDS) {
        const s = squads[kind];
        s.hull.count = s.glow.count = s.count;
        if (s.count === 0) continue;
        s.hull.instanceMatrix.needsUpdate = true;
        s.hull.instanceColor!.needsUpdate = true;
        s.flash.needsUpdate = true;
        s.gains.needsUpdate = true;
      }
    },
  };
}

const ORIGIN = new THREE.Vector3(0, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);
const NOSE = new THREE.Vector3(0, 0, -1);
const white = new THREE.Color(1, 1, 1);

/**
 * Drones face the player unless their velocity says otherwise: parked or strafing
 * they keep their nose on you, at speed (arriving, peeling away) they fly nose-first.
 * Returns how far the velocity has taken the nose over: 0 = on you … 1 = flying.
 */
function headOn(out: THREE.Vector3, toPlayer: THREE.Vector3, velocity: THREE.Vector3, speed: number): number {
  const k = clamp01((speed - 28) / 40);
  out.copy(toPlayer);
  if (k > 0) out.multiplyScalar(1 - k).addScaledVector(velocity, k / speed).normalize();
  return k;
}
