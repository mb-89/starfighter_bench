// ─────────────────────────────────────────────────────────────────────────────
// frigate.ts — the picket frigate, alive.
//
// models/frigate.ts says what the pieces are; this layer moves and lights them
// from world.boss and the parts that ride it (found through boss.turretIds and
// boss.coreId), so a rebuilt renderer picks the fight up exactly where it stands:
//
//   arriving  dives in bow-down with its engines blazing — the one time you see
//             the whole length of it — then levels off, lights its decks bank by
//             bank and runs its turrets out
//   turrets   living heads track you; the pair about to fire winds up first.
//             A dead one is a burnt stump
//   core      the lids slide with boss.shutter. The reactor pulses, brightens as
//             it is bared and as the lance charges, stutters when nearly dead and
//             flashes when hit; the grilles round the eye glow while it vents
//   dying     the five sections shear apart along their joints, the breaks
//             burning; the lights fail deck by deck
//   leaving   turrets in, engines up, bow lifting as it pulls away
//
// The lance beam, the jump flash and every explosion belong to the effects.
// Draw calls: hull, lights, glare.
// ─────────────────────────────────────────────────────────────────────────────

import * as THREE from "three";
import type { Enemy } from "../world.ts";
import type { Layer, RenderCtx } from "./layer.ts";
import { damp, lerp } from "./layer.ts";
import { FRIGATE as F } from "../frigate-layout.ts";
import { PAL } from "../palette.ts";
import { buildFrigate, PART, LIGHT, LIGHT_COUNT, SECTIONS } from "./models/frigate.ts";
import { createRig } from "./models/rig.ts";
import { createLights, liveGlow, liveHull, setLight } from "./models/live.ts";

const TURRETS = F.turrets.length;

/** How far the bow is down as it drops out of its jump (radians); it levels off as it brakes. */
const DIVE = 0.4;
/** How far the bow lifts as it pulls away. */
const CLIMB = 0.2;
/** Seconds before a volley that the firing pair starts to wind up. */
const TELL = 0.7;
/** Seconds the pieces fly on after the hull has gone up. */
const AFTERGLOW = 0.9;
/** When each section's lights come on during the arrival (in tenths of it, after the first four), in PART order. */
const WAKE = [0, 2.6, 3.6, 1, 1.6];

/**
 * How each section leaves the hull as it dies, in PART order: drift (units) and
 * tumble (radians) per second², in scene space (x right, y up, z toward the player).
 */
const BREAK: readonly { drift: readonly number[]; tumble: readonly number[] }[] = [
  { drift: [0, -1.4, 1.2], tumble: [0.11, 0.02, 0.05] }, // bow: dips
  { drift: [0.8, 0.9, -1.5], tumble: [-0.03, 0.05, -0.09] }, // neck
  { drift: [-2.2, 3.4, -7], tumble: [-0.15, -0.11, 0.06] }, // stern: kicks up and falls behind
  { drift: [5.5, 1.4, -1.8], tumble: [0.05, -0.16, -0.24] }, // right wing shears off
  { drift: [-5, -2.2, -2.6], tumble: [0.13, 0.12, 0.3] }, // left wing
];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smooth(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Cheap smooth noise in 0..1 from sim time: failing lights stutter the same way in every screenshot. */
function flicker(t: number, rate: number, seed: number): number {
  return 0.5 + 0.25 * Math.sin(t * rate + seed) + 0.15 * Math.sin(t * rate * 2.31 + seed * 1.7) + 0.1 * Math.sin(t * rate * 4.77 + seed * 2.9);
}

export function createFrigate(ctx: RenderCtx): Layer {
  const model = buildFrigate();
  const rig = createRig(ctx, model.pivots, model.parents);
  const part = rig.parts;
  const rest = part.map((bone) => bone.position.clone());

  const emit = createLights(LIGHT_COUNT); // what the lit hull adds, per channel
  const light = createLights(LIGHT_COUNT); // what the glow meshes show, per channel
  const wash = new THREE.Color(0, 0, 0);
  rig.skin(ctx.own(model.hull), ctx.own(liveHull(emit, wash, { rough: 0.62, metal: 0.45 })));
  rig.skin(ctx.own(model.glow), ctx.own(liveGlow(light)));
  rig.skin(ctx.own(model.flare), ctx.own(liveGlow(light, { additive: true, fog: false })));
  rig.root.visible = false;
  ctx.scene.add(rig.root);

  // scratch
  const guns: (Enemy | null)[] = F.turrets.map(() => null);
  const aim = new THREE.Vector3();
  const look = new THREE.Matrix4();
  const level = new THREE.Quaternion();
  const tmp = new THREE.Color();

  // the little that is remembered between frames
  let vent = 0; // eased heat of the grilles
  let apart = 0; // seconds of break-up drawn so far
  let after = 0; // seconds of afterglow left once the hull has gone
  let fresh = true;

  /** Put the five sections `s` seconds into the break-up (0 = whole), at `size` of full scale. */
  const scatter = (s: number, size: number) => {
    const k = s * s;
    for (let i = 0; i < SECTIONS; i++) {
      const { drift, tumble } = BREAK[i];
      part[i].position.set(rest[i].x + drift[0] * k, rest[i].y + drift[1] * k, rest[i].z + drift[2] * k);
      part[i].rotation.set(tumble[0] * k, tumble[1] * k, tumble[2] * k);
      part[i].scale.setScalar(size);
    }
  };

  const dark = () => {
    for (let i = 1; i < LIGHT_COUNT; i++) {
      light[i].setRGB(0, 0, 0);
      emit[i].setRGB(0, 0, 0);
    }
  };

  return {
    name: "frigate",

    event(ev) {
      if (ev.kind === "bossDeath") after = AFTERGLOW;
    },

    reset() {
      fresh = true;
      after = 0;
      apart = 0;
    },

    frame(view) {
      const { w, T } = view;
      const boss = w.boss;
      const t = view.simTime;
      const dt = view.fxDt;

      if (!boss) {
        // the hull has just gone up: what is left of it flies on for a moment, burning away
        rig.root.visible = after > 0;
        if (after <= 0) return;
        after -= dt;
        apart += dt * 1.6;
        const left = clamp01(after / AFTERGLOW);
        scatter(apart, Math.sqrt(left));
        dark();
        setLight(emit[LIGHT.tear], PAL.fireCore, 5 * left);
        wash.setHex(PAL.fire).multiplyScalar(1.4 * (1 - left) + 0.3);
        return;
      }

      const a = view.alpha;
      const since = Math.max(0, boss.stateT - (1 - a) / view.simHz);
      rig.root.visible = true;
      rig.root.position.set(lerp(boss.prev.x, boss.pos.x, a), lerp(boss.prev.y, boss.pos.y, a), -lerp(boss.prev.z, boss.pos.z, a));
      after = 0;

      // ── where the fight stands ──
      let pitch = 0; // + = bow down
      let power = 1; // engines
      let stow = 0; // 1 = turrets run in
      let awake = 99; // how far the decks have been lit (see WAKE)
      let failing = 0; // 0..1 through the dying
      apart = 0;
      switch (boss.state) {
        case "arriving": {
          const u = clamp01(since / Math.max(0.1, T.bossArriveTime));
          pitch = DIVE * Math.pow(1 - u, 1.5);
          power = (1.9 - 0.9 * u) * smooth(0, 0.06, u);
          stow = 1 - smooth(0.7, 0.95, u);
          awake = (u - 0.4) * 10;
          break;
        }
        case "leaving": {
          const u = clamp01(since / Math.max(0.1, T.bossLeaveTime));
          pitch = -CLIMB * smooth(0, 1, u);
          power = (1 + 1.4 * smooth(0, 0.35, u)) * (1 - smooth(0.75, 1, u));
          stow = smooth(0, 0.3, u);
          break;
        }
        case "dying":
          apart = since;
          failing = clamp01(since / Math.max(0.1, T.bossDeathTime));
          power = Math.max(0, 1 - failing * 2.4) * (flicker(t, 29, 1.3) > 0.42 ? 1 : 0.2);
          break;
      }
      rig.root.rotation.set(pitch, 0, 0);
      scatter(apart, 1);
      wash.setHex(PAL.ember).multiplyScalar(0.12 * smooth(0.5, 1, failing));
      setLight(emit[LIGHT.tear], PAL.fire, smooth(0, 0.2, failing) * (2 + 1.6 * flicker(t, 19, 0.7)));

      // ── decks: on bank by bank as it arrives, failing section by section as it dies ──
      for (let i = 0; i < SECTIONS; i++) {
        const on = clamp01(awake - WAKE[i]);
        const starting = on < 1 ? on * (0.4 + 0.6 * flicker(t, 53, i)) : 1;
        const failed = failing > 0 && flicker(t, 31, i * 5.1) < failing * 1.5 - i * 0.1 ? 0.05 : 1;
        light[LIGHT.windows + i].setScalar(starting * failed);
      }
      const running = awake > 0 && failing < 0.5 && t % 1.5 < 0.07;
      setLight(light[LIGHT.strobe], 0xffe6ff, running ? 9 : 0);

      // ── engines: the glare the bow is seen against ──
      const burn = power * (0.93 + 0.07 * Math.sin(t * 1.7));
      const hot = clamp01(burn - 1);
      light[LIGHT.engine].setHex(PAL.enemyGlow2).lerp(tmp.setHex(0xffe6ff), 0.3 + hot * 0.5).multiplyScalar(Math.min(1, burn * 3) * (3 + 3.5 * burn));
      setLight(emit[LIGHT.engine], PAL.enemyGlow2, 0.5 * burn);
      light[LIGHT.plume].setHex(PAL.enemyGlow2).lerp(tmp.setHex(PAL.enemyGlow), 0.35).multiplyScalar(1.5 * burn);
      light[LIGHT.halo].setHex(PAL.enemyGlow2).lerp(tmp.setHex(PAL.enemyGlow), 0.4 + 0.3 * hot).multiplyScalar(0.5 * burn);

      // ── the parts that ride the hull ──
      let core: Enemy | null = null;
      for (let k = 0; k < TURRETS; k++) guns[k] = null;
      for (const e of w.enemies) {
        if (e.parentId !== boss.id || !e.alive) continue;
        if (e.id === boss.coreId) core = e;
        else if (e.kind === "turret") {
          const k = boss.turretIds.indexOf(e.id);
          if (k >= 0) guns[k] = e;
        }
      }

      // ── turrets ──
      // the sim fires them in pairs, upper then lower; a pair that is gone hands its turn to the other
      let pair = (boss.volley % 2) * 2;
      if (!guns[pair] && !guns[pair + 1]) pair = 2 - pair;
      const volley = boss.state === "turrets";
      const windup = !volley ? 0 : boss.burst > 0 ? 1 : clamp01(1 - boss.fireCd / TELL);
      level.copy(rig.root.quaternion).invert();
      for (let k = 0; k < TURRETS; k++) {
        const head = part[PART.turret + k];
        const gun = guns[k];
        const at = F.turrets[k];
        if (!gun) {
          // a burnt stump, still smouldering
          head.scale.setScalar(0);
          light[LIGHT.gun + k].setRGB(0, 0, 0);
          emit[LIGHT.gun + k].setRGB(0, 0, 0);
          const smoulder = (0.3 + 0.7 * flicker(t, 11, k * 2.7)) * (1 - failing);
          setLight(emit[LIGHT.ember + k], PAL.ember, 0.8 * smoulder);
          setLight(light[LIGHT.ember + k], PAL.fireDeep, 2.4 * smoulder);
          continue;
        }
        aim.set(ctx.pose.x - rig.root.position.x - at.x, ctx.pose.y - rig.root.position.y - at.y, at.z - rig.root.position.z);
        aim.applyQuaternion(level);
        look.lookAt(aim, ORIGIN, UP);
        head.quaternion.setFromRotationMatrix(look).slerp(IDENTITY, stow);
        head.scale.setScalar(lerp(1, 0.72, stow));
        head.position.copy(rest[PART.turret + k]);
        head.position.y -= Math.sign(at.y) * 1.6 * stow;
        const mine = k === pair || k === pair + 1 ? windup : 0;
        const firing = mine > 0 && boss.burst > 0 ? 2 + 2 * Math.sin(t * 61) : 0;
        setLight(light[LIGHT.gun + k], PAL.enemyGlow2, (1 - stow) * (0.7 + mine * mine * 7 + firing));
        setLight(emit[LIGHT.gun + k], 0xffffff, 6 * clamp01(gun.hitFlash / 0.1));
        emit[LIGHT.ember + k].setRGB(0, 0, 0);
        light[LIGHT.ember + k].setRGB(0, 0, 0);
      }

      // ── the eye ──
      const open = lerp(boss.prevShutter, boss.shutter, a);
      part[PART.lidUp].position.y = rest[PART.lidUp].y + open * F.shutterTravel;
      part[PART.lidDown].position.y = rest[PART.lidDown].y - open * F.shutterTravel;

      const lance = boss.state === "core";
      if (core) {
        const health = core.hp / Math.max(1, core.maxHp);
        const beat = 0.5 + 0.5 * Math.sin(t * (2.4 + 5 * (1 - health)));
        const hit = clamp01(core.hitFlash / 0.1);
        let gain = 1.6 + 0.9 * beat + open * 2.6 + boss.beamCharge * 4.5 + hit * 9;
        if (boss.beamOn) gain += 6 + 2 * Math.sin(t * 73);
        if (health < 0.3 && flicker(t, 41, 3.3) < 0.42) gain *= 0.25; // nearly dead: it stutters
        gain *= clamp01(awake);
        light[LIGHT.core].setHex(PAL.core).lerp(WHITE, Math.max(hit, boss.beamOn ? 0.5 : boss.beamCharge * 0.3)).multiplyScalar(gain);
      } else {
        // a dead reactor gutters out
        setLight(light[LIGHT.core], PAL.core, 0.9 * (1 - failing) * flicker(t, 27, 0.4) ** 2 * (boss.state === "dying" ? 1 : 0));
      }
      emit[LIGHT.core].copy(light[LIGHT.core]).multiplyScalar(0.04);
      light[LIGHT.corona].copy(light[LIGHT.core]).multiplyScalar(0.1 * open);

      // studs round the aperture: a slow idle, a racing pulse while the lance takes aim, solid once it has locked
      let rim = 1.3;
      if (lance && boss.beat === "charging") rim = 1.5 + 5 * boss.beamCharge * (boss.beamLocked ? 1 : 0.5 + 0.5 * Math.sin(t * 34));
      else if (lance && boss.beamOn) rim = 7;
      setLight(light[LIGHT.rim], PAL.enemyGlow, rim * clamp01(awake) * (1 - failing));

      // orb ports wind up before each fan
      const fan = lance && boss.beat === "sealed" ? clamp01(1 - boss.fireCd / 0.45) : 0;
      setLight(light[LIGHT.orb], PAL.orb, (0.7 + 7 * fan * fan) * clamp01(awake) * (1 - failing));

      // grilles: heat builds while the lance burns and bleeds off through the vent window
      let heat = 0;
      if (lance && boss.beat === "firing") heat = clamp01(boss.beatT / Math.max(0.1, T.bossBeamTime));
      else if (lance && boss.beat === "venting") heat = 1 - 0.55 * clamp01(boss.beatT / Math.max(0.1, T.bossVentTime));
      else if (lance && boss.beat === "closing") heat = 0.25;
      vent = fresh ? heat : damp(vent, heat, 5, dt);
      setLight(light[LIGHT.vent], PAL.beam, vent * (4.5 + 1.5 * flicker(t, 23, 2.2)));

      fresh = false;
    },
  };
}

const ORIGIN = new THREE.Vector3(0, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);
const IDENTITY = new THREE.Quaternion();
const WHITE = new THREE.Color(1, 1, 1);
