// ─────────────────────────────────────────────────────────────────────────────
// rocks.ts — the debris field: tumbling, chiselled rock.
//
// Every free rock in world.asteroids is one instance of one of a few shapes, so
// a whole field costs three draw calls. Which shape, which way up, how fast it
// tumbles and what colour it is all come from the rock's own seed and the sim clock:
// nothing is remembered here, so a rebuilt renderer (or a rewound tape) shows the
// same field.
//
// What the picture needs from a rock:
//   • it must read as a solid, dangerous thing at a glance — hard facets, a warm
//     rim where the sun behind it catches an edge;
//   • it must tell you that you are hurting it — the cracks glow hotter as its hit
//     points run down, until it breaks;
//   • it must arrive, not appear — past the end of the haze it is not drawn at
//     all, and it sifts into view before the haze lets go of it.
// A fragment still riding inside its parent rock is not drawn: it is the parent.
// ─────────────────────────────────────────────────────────────────────────────

import * as THREE from "three";
import type { Layer, RenderCtx } from "./layer.ts";
import { place, SUN_DIR } from "./layer.ts";
import { hullMat } from "./materials.ts";
import { PAL } from "../palette.ts";

const SHAPES = 3;
const MAX_PER_SHAPE = 160;
/** The sunward edge at its brightest, per unit of T.sunLight (under a lit hull, and under the bloom line). */
const RIM = 0.7;
/** The same light, spread thin over every facet that faces the sun: the rock has a warm side. */
const RIM_WASH = 0.14;
/** How bright the cracks of a rock about to break burn (well into bloom). */
const CRACK_GLOW = 7;

/**
 * One rock shape: a ball, made lumpy, then struck flat by a handful of blows.
 * The farthest point is exactly 1 from the centre, so a rock never looks bigger
 * than the sphere the sim collides with.
 */
function chisel(random: () => number): THREE.BufferGeometry {
  const geometry = new THREE.IcosahedronGeometry(1, 2);
  const positions = geometry.getAttribute("position") as THREE.BufferAttribute;
  const anyDirection = () => new THREE.Vector3(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1).normalize();
  const lumps = [0, 1, 2].map(() => ({ axis: anyDirection(), waves: 1.5 + 2 * random(), phase: random() * 6.28 }));
  const blows = Array.from({ length: 7 + Math.floor(random() * 4) }, () => ({ normal: anyDirection(), depth: 0.7 + 0.24 * random() }));
  const squash = new THREE.Vector3(1, 0.84 + 0.16 * random(), 0.8 + 0.2 * random());

  const v = new THREE.Vector3();
  let farthest = 0;
  for (let i = 0; i < positions.count; i++) {
    v.fromBufferAttribute(positions, i).normalize();
    let radius = 1;
    for (const l of lumps) radius += 0.07 * Math.sin(v.dot(l.axis) * l.waves * 3 + l.phase);
    v.multiplyScalar(radius);
    for (const b of blows) {
      const over = v.dot(b.normal) - b.depth;
      if (over > 0) v.addScaledVector(b.normal, -over);
    }
    v.multiply(squash);
    farthest = Math.max(farthest, v.length());
    positions.setXYZ(i, v.x, v.y, v.z);
  }
  geometry.scale(1 / farthest, 1 / farthest, 1 / farthest);

  // every facet its own shade of the rock's colour: mineral, not plastic
  const shades = new Float32Array(positions.count * 3);
  for (let face = 0; face < positions.count / 3; face++) {
    shades.fill(0.78 + 0.44 * random(), face * 9, face * 9 + 9);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(shades, 3));
  geometry.deleteAttribute("uv");
  geometry.computeVertexNormals();
  return geometry;
}

const fraction = (x: number) => x - Math.floor(x);

export function createRocks(ctx: RenderCtx): Layer {
  const sunRim = new THREE.Color();
  const material = ctx.own(hullMat(0xffffff, { rough: 0.95, metal: 0 }));
  material.vertexColors = true;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSun = { value: new THREE.Vector3(SUN_DIR.x, SUN_DIR.y, SUN_DIR.z) };
    shader.uniforms.uSunRim = { value: sunRim };
    shader.uniforms.uCrack = { value: new THREE.Color(PAL.rockHot).multiplyScalar(CRACK_GLOW) };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", /* glsl */ `#include <common>
        attribute vec2 aRock; // damage 0..1, seed
        varying vec2 vRock;
        varying vec3 vGrain;
        varying vec3 vBall;`)
      .replace("#include <begin_vertex>", /* glsl */ `#include <begin_vertex>
        vRock = aRock;
        vGrain = position;
        // the way out from the rock's centre, as the lens sees it: the round thing under the facets
        vBall = normalMatrix * (mat3(instanceMatrix) * position);`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", /* glsl */ `#include <common>
        uniform vec3 uSun;
        uniform vec3 uSunRim;
        uniform vec3 uCrack;
        varying vec2 vRock;
        varying vec3 vGrain;
        varying vec3 vBall;
        // interfering sheets of sine: where the sum crosses zero is a web of curved lines, fixed to the rock
        float veins(vec3 p) {
          return sin(p.x * 2.3 + 1.6 * sin(p.y * 1.7 + p.z * 1.3)) + sin(p.y * 2.9 + 1.4 * sin(p.z * 2.1 + p.x * 0.9)) + sin(p.z * 2.6 + 1.5 * sin(p.x * 1.9 + p.y * 2.3));
        }`)
      .replace("#include <clipping_planes_fragment>", /* glsl */ `#include <clipping_planes_fragment>
        #if defined(USE_FOG) && !defined(FOG_EXP2)
          // beyond the haze a rock is not there yet; it sifts in, pixel by pixel, before the haze lets go of it
          float arrived = 1.0 - smoothstep(fogFar, fogFar + 16.0, vFogDepth);
          if (arrived < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
        #endif`)
      .replace("#include <emissivemap_fragment>", /* glsl */ `#include <emissivemap_fragment>
        {
          // The sun is ahead of you, so it is behind most rocks: the limb that faces it lights up warm.
          // Where the limb is comes from the round shape (a facet is either grazing or it is not, and
          // a rim made of whole facets flickers as the rock turns); how much each facet catches is its own.
          vec3 toEye = normalize(vViewPosition);
          vec3 sun = normalize(mat3(viewMatrix) * uSun);
          vec3 ball = normalize(vBall);
          // a band a tenth of the rock wide, not a hairline: it has to read on a rock a few pixels across
          float limb = smoothstep(0.25, 0.9, 1.0 - clamp(dot(ball, toEye), 0.0, 1.0));
          float sunward = smoothstep(-0.6, 0.3, dot(ball, sun)); // a rock right in front of the sun is ringed all the way round
          float facing = smoothstep(-0.1, 0.5, dot(normal, sun));
          totalEmissiveRadiance += uSunRim * (limb * sunward * (0.45 + 0.55 * facing) + ${RIM_WASH.toFixed(3)} * facing);
          if (vRock.x > 0.004) {
            float width = 0.05 + 0.3 * vRock.x;
            float crack = 1.0 - smoothstep(0.0, width, abs(veins(vGrain * 2.1 + vRock.y * 37.0)));
            totalEmissiveRadiance += uCrack * crack * crack * vRock.x * vRock.x;
          }
        }`);
  };

  const shapes = Array.from({ length: SHAPES }, () => {
    const geometry = ctx.own(chisel(ctx.random));
    const state = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PER_SHAPE * 2), 2);
    state.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("aRock", state);
    const mesh = new THREE.InstancedMesh(geometry, material, MAX_PER_SHAPE);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PER_SHAPE * 3), 3);
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    ctx.scene.add(mesh);
    return { mesh, state, used: 0 };
  });

  const pale = new THREE.Color(PAL.rock);
  const dark = new THREE.Color(PAL.rockDark);
  const ruddy = new THREE.Color(PAL.planetBand); // some of the field is the giant's own rubble
  // sunlight that has come through the ember nebula it sits in: what reaches a rock's edge is gold, not cream
  const rimLight = new THREE.Color(PAL.sun).lerp(new THREE.Color(PAL.nebulaEmber), 0.35);
  const tint = new THREE.Color();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const axis = new THREE.Vector3();
  const pose = new THREE.Euler();
  const turn = new THREE.Quaternion();
  const spin = new THREE.Quaternion();
  const matrix = new THREE.Matrix4();

  return {
    name: "rocks",
    frame(view) {
      const T = view.T;
      sunRim.copy(rimLight).multiplyScalar(RIM * T.sunLight);
      for (const s of shapes) s.used = 0;

      for (const rock of view.w.asteroids) {
        if (!rock.alive || rock.parentId !== null) continue;
        const seed = rock.seed;
        const shape = shapes[Math.min(SHAPES - 1, Math.floor(seed * SHAPES))];
        if (shape.used >= MAX_PER_SHAPE) continue;
        const i = shape.used++;

        // which way up it started, and the slow tumble since: small rocks turn faster than boulders
        place(position, rock, view.alpha);
        pose.set(seed * 61.1, seed * 97.3, seed * 33.7);
        turn.setFromEuler(pose);
        axis.set(fraction(seed * 7.31) - 0.5, fraction(seed * 13.7) - 0.5, fraction(seed * 29.3) - 0.5);
        if (axis.lengthSq() < 1e-6) axis.set(0, 1, 0);
        const rate = (0.25 + 0.75 * fraction(seed * 53.9)) * 1.6 / (1 + rock.radius * 0.5);
        spin.setFromAxisAngle(axis.normalize(), view.simTime * rate);
        matrix.compose(position, turn.premultiply(spin), scale.setScalar(rock.radius));
        shape.mesh.setMatrixAt(i, matrix);

        // most of the field is blue-grey, from pale to nearly black; one rock in five is plainly ruddy
        const ruddiness = fraction(seed * 71.3);
        tint.copy(pale).lerp(dark, 0.25 + 0.75 * fraction(seed * 17.9)).lerp(ruddy, 0.5 * ruddiness * ruddiness * ruddiness);
        shape.mesh.setColorAt(i, tint);

        const whole = Math.max(1e-3, rock.radius * T.asteroidHpPerRadius);
        shape.state.setXY(i, Math.min(1, Math.max(0, 1 - rock.hp / whole)), seed);
      }

      for (const s of shapes) {
        s.mesh.count = s.used;
        if (s.used === 0) continue;
        s.mesh.instanceMatrix.needsUpdate = true;
        s.mesh.instanceColor!.needsUpdate = true;
        s.state.needsUpdate = true;
      }
    },
    dispose() {
      for (const s of shapes) s.mesh.dispose();
    },
  };
}
