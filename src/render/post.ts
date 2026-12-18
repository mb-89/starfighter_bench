// ─────────────────────────────────────────────────────────────────────────────
// post.ts — the HDR chain: everything between "the scene, drawn" and "the
// frame, shown".
//
//   scene → MSAA linear float target → bloom pyramid (stage/bloom.ts)
//         → one composite pass (stage/composite.ts) → the canvas
//
// CALIBRATION — the contract every material is built on: a white lit hull lands
// just under 1.0 in the float target and does not glow; a glow material at 3 and
// above does. T.bloomThreshold is that line. Check any model with ?zebra.
//
// It also owns the whole-screen feedback the choreography fires (PostFx) —
// flashes, the damage vignette, shockwave ripples — and the lens that reacts to
// speed. All of it runs on sim time: paused, nothing decays and the grain holds
// still. The one thing on the wall clock is the resolution governor
// (stage/resolution.ts), because frame times are what it is there to protect.
// ─────────────────────────────────────────────────────────────────────────────

import * as THREE from "three";
import type { Layer, PostFx, RenderCtx } from "./layer.ts";
import { damp } from "./layer.ts";
import { PAL } from "../palette.ts";
import { createFullscreen } from "./stage/fullscreen.ts";
import { createBloom } from "./stage/bloom.ts";
import { createComposite, MAX_SHOCKS, MAX_LENS_TAPS } from "./stage/composite.ts";
import { createResolutionGovernor } from "./stage/resolution.ts";

export interface PostLayer extends Layer, PostFx {
  /** Draw the frame (scene.ts calls this last, and only when view.draw is set). */
  render(): void;
  /** Internal resolution scale in use (1 = native). */
  scale(): number;
}

const MSAA_SAMPLES = 4;
const MAX_FLASHES = 6;
const SHOCK_LIFE = 0.75; // seconds for a ripple to cross and fade
const SHOCK_REACH = 0.95; // how far it travels, in screen heights
const SHOCK_BEND = 0.035; // how hard a full-strength ripple bends the picture (uv)
const STING_FADE = 2.6; // the damage vignette lets go at this rate (1/s)…
const JOLT_FADE = 11; // …the colour split much faster: a jolt, not a filter
const FRINGE_REST = 0.0008; // colour split at the corners with nothing going on (uv scale)
const FRINGE_BOOST = 0.006;
const FRINGE_HIT = 0.018;
const JOLT_HIT = 0.007; // whole-frame split on a full-strength hit
const SMEAR_BOOST = 0.04; // radial smear at the corners at full boost (uv scale)
const GRAIN_STEP = 2.2 / 255; // T.filmGrain 1 = this much, in display values

interface Flash { color: THREE.Color; strength: number; life: number; age: number; }
interface Shock { x: number; y: number; strength: number; age: number; }

export function createPost(ctx: RenderCtx): PostLayer {
  const { renderer, camera } = ctx;
  const scene = ctx.scene as THREE.Scene; // the stage's own layers are handed the real scene
  renderer.toneMapping = THREE.NoToneMapping; // the composite pass maps tone; materials write linear light
  renderer.setClearColor(0x000000, 1);

  const target = ctx.own(new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: MSAA_SAMPLES }));
  const fullscreen = createFullscreen(renderer, ctx.own);
  const bloom = createBloom(fullscreen, ctx.own);
  const composite = createComposite(new URLSearchParams(location.search).has("zebra"), PAL.hurt);
  ctx.own(composite.material);
  const u = composite.uniforms;
  const governor = createResolutionGovernor();

  const flashes: Flash[] = [];
  for (let i = 0; i < MAX_FLASHES; i++) flashes.push({ color: new THREE.Color(), strength: 0, life: 1, age: 1 });
  const shocks: Shock[] = [];
  for (let i = 0; i < MAX_SHOCKS; i++) shocks.push({ x: 0, y: 0, strength: 0, age: SHOCK_LIFE });
  let sting = 0; // damage vignette, 0..1
  let jolt = 0; // chromatic jolt, 0..1
  let boost = 0; // smoothed forward thrust, 0..1: what the lens reacts to
  let fresh = true; // first frame, or a new world: nothing remembered to ease from
  let threshold = 1, radius = 0.6, strength = 0.85;
  let cssWidth = 1, cssHeight = 1, ratio = 1;

  const fit = () => {
    const s = governor.scale();
    const width = Math.max(2, Math.round((cssWidth * ratio * s) / 2) * 2);
    const height = Math.max(2, Math.round((cssHeight * ratio * s) / 2) * 2);
    target.setSize(width, height);
    bloom.resize(width, height);
    u.uSize.value.set(cssWidth * ratio, cssHeight * ratio);
  };

  /** The slot to reuse: a finished one if there is one, else the one with the least left to give. */
  const weakest = <S extends { strength: number; age: number }>(slots: S[], life: (s: S) => number): S => {
    let pick = slots[0];
    let least = Infinity;
    for (const s of slots) {
      const left = s.age >= life(s) ? 0 : s.strength * (1 - s.age / life(s));
      if (left < least) { least = left; pick = s; }
    }
    return pick;
  };

  return {
    name: "post",

    flash(color, amount, life = 0.25) {
      if (!(amount > 0) || !(life > 0)) return;
      const f = weakest(flashes, (s) => s.life);
      f.color.setHex(color);
      f.strength = amount;
      f.life = life;
      f.age = 0;
    },

    hurt(amount) {
      const a = Math.min(1, Math.max(0, amount));
      sting = Math.max(sting, a);
      jolt = Math.max(jolt, a);
    },

    shock(sx, sy, amount) {
      if (!(amount > 0)) return;
      const s = weakest(shocks, () => SHOCK_LIFE);
      s.x = sx;
      s.y = 1 - sy; // callers give y down; the pass works y up
      s.strength = Math.min(1.5, amount);
      s.age = 0;
    },

    scale: () => governor.scale(),

    reset() {
      for (const f of flashes) f.age = f.life;
      for (const s of shocks) s.age = SHOCK_LIFE;
      sting = 0;
      jolt = 0;
      fresh = true;
    },

    frame(view) {
      const { T } = view;
      const dt = view.fxDt;

      // ── whole-screen feedback, on sim time ──
      let r = 0, g = 0, b = 0;
      for (const f of flashes) {
        if (f.age >= f.life) continue;
        f.age += dt;
        const k = Math.max(0, 1 - f.age / f.life);
        const a = f.strength * k * k;
        r += f.color.r * a; g += f.color.g * a; b += f.color.b * a;
      }
      u.uFlash.value.setRGB(r, g, b);

      for (let i = 0; i < MAX_SHOCKS; i++) {
        const s = shocks[i];
        const v = u.uShock.value[i];
        if (s.age < SHOCK_LIFE) s.age += dt;
        if (s.age >= SHOCK_LIFE) { v.w = 0; continue; }
        const k = s.age / SHOCK_LIFE;
        const out = 1 - (1 - k) * (1 - k); // fast off the mark, easing as it spreads
        v.set(s.x, s.y, out * SHOCK_REACH, s.strength * SHOCK_BEND * (1 - k) * (1 - k));
      }

      sting = damp(sting, 0, STING_FADE, dt);
      jolt = damp(jolt, 0, JOLT_FADE, dt);
      if (fresh) {
        // a rebuilt renderer, or a step along the flight tape: the lens is as far open as the speed has got
        fresh = false;
        boost = Math.min(1, Math.max(0, (view.w.speed - T.cruiseSpeed) / Math.max(1, T.boostSpeed - T.cruiseSpeed)));
      }
      boost = damp(boost, Math.max(0, view.w.ship.thrust), 6, dt);
      u.uHurt.value = sting;

      // ── the lens ──
      const smear = T.speedBlur * SMEAR_BOOST * boost * boost;
      u.uFringe.value = T.lensFringe * (FRINGE_REST + FRINGE_BOOST * boost + FRINGE_HIT * jolt);
      u.uJolt.value = T.lensFringe * JOLT_HIT * jolt;
      u.uSmear.value = smear;
      u.uTaps.value = 3 + Math.round((MAX_LENS_TAPS - 3) * Math.min(1, smear / (SMEAR_BOOST * 0.6)));

      // ── the look ──
      threshold = T.bloomThreshold;
      radius = T.bloomRadius;
      strength = T.bloomStrength;
      u.uThreshold.value = threshold;
      u.uExposure.value = T.exposure;
      u.uVignette.value = T.vignette;
      u.uGrain.value = T.filmGrain * GRAIN_STEP;
      u.uSeed.value = Math.floor(view.simTime * 7919) % 65536;

      // ── frame-rate governor: real frames only, never a paused or skipped one ──
      if (!T.dynamicResolution) {
        if (governor.release()) fit();
      } else if (view.draw && !view.time.paused && governor.sample(view.frameDt)) {
        fit();
      }
    },

    resize(width, height, pixelRatio) {
      cssWidth = width;
      cssHeight = height;
      ratio = pixelRatio;
      fit();
    },

    render() {
      renderer.autoClear = true;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);

      renderer.autoClear = false; // the passes below cover every pixel (and the pyramid adds onto itself)
      u.tScene.value = target.texture;
      u.tBloom.value = bloom.render(target.texture, threshold, radius);
      u.uBloom.value = strength * bloom.gain();
      fullscreen.draw(composite.material, null);
      renderer.autoClear = true;
    },
  };
}
