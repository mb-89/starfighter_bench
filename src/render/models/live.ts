// live.ts — materials that can be told, per frame, which of their lights are on.
//
// A model is one lit mesh plus one glow mesh, yet its engines, heat-soaked
// barrels and warning lamps all change on their own. So every face carries a
// light CHANNEL (sculpt.channel(i)) and the material looks its colour up:
//
//   glow meshes   face colour × channel colour        (channel 0 is plain white)
//   lit meshes    lighting + channel colour as emission (channel 0 is black)
//
// One model: the channel colours are a uniform array — set `light[i]` and every
// face on channel i follows. A swarm (instanced drones): three gains and a
// white-hot flash per instance, so sixty drones still cost two draw calls.
//
// Both are the stock families from materials.ts with a few shader lines added,
// so bloom calibration, fog and tone mapping behave exactly as everywhere else.
import * as THREE from "three";
import { hullMat, glowMat, type HullOptions, type GlowOptions } from "../materials.ts";

type Shader = Parameters<THREE.Material["onBeforeCompile"]>[0];

/** Add shader lines to a stock material. `key` names the variant, so three compiles it once. */
export function patch(m: THREE.Material, key: string, edit: (shader: Shader) => void) {
  m.onBeforeCompile = edit;
  m.customProgramCacheKey = () => key;
}

/** `source` with `code` inserted right after one of three's shader chunks. */
export function after(source: string, chunk: string, code: string): string {
  return source.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`);
}

/** HDR colours, one per channel. Write them with setLight(). */
export type Lights = THREE.Color[];

export function createLights(channels: number): Lights {
  const out: Lights = [];
  for (let i = 0; i < channels; i++) out.push(new THREE.Color(0, 0, 0));
  return out;
}

/** light = sRGB hex × gain (1 = plain colour, 3+ blooms). No allocation. */
export function setLight(light: THREE.Color, hex: number, gain: number): void {
  light.setHex(hex).multiplyScalar(gain);
}

/**
 * A lit hull whose faces glow by channel: `emit[i]` is added to every face on
 * channel i, and `wash` to the whole model (a shield shimmer, a hit flash).
 */
export function liveHull(emit: Lights, wash: THREE.Color, o: HullOptions = {}): THREE.MeshStandardMaterial {
  const m = hullMat(0xffffff, o);
  m.vertexColors = true;
  const n = emit.length;
  patch(m, `live-hull-${n}`, (shader) => {
    shader.uniforms.uEmit = { value: emit };
    shader.uniforms.uWash = { value: wash };
    shader.vertexShader = after(
      after(shader.vertexShader, "common", `attribute float channel;\nuniform vec3 uEmit[${n}];\nvarying vec3 vEmit;`),
      "color_vertex", "vEmit = uEmit[int(channel + 0.5)];",
    );
    shader.fragmentShader = after(
      after(shader.fragmentShader, "common", "varying vec3 vEmit;\nuniform vec3 uWash;"),
      "emissivemap_fragment", "totalEmissiveRadiance += vEmit + uWash;",
    );
  });
  return m;
}

/** A glow mesh whose faces are tinted by channel: colour = face colour × `light[channel]`. */
export function liveGlow(light: Lights, o: GlowOptions = {}): THREE.MeshBasicMaterial {
  const m = glowMat(0xffffff, 1, o);
  m.vertexColors = true;
  const n = light.length;
  patch(m, `live-glow-${n}`, (shader) => {
    shader.uniforms.uLight = { value: light };
    shader.vertexShader = after(
      after(shader.vertexShader, "common", `attribute float channel;\nuniform vec3 uLight[${n}];`),
      "color_vertex", "vColor.rgb *= uLight[int(channel + 0.5)];",
    );
  });
  return m;
}

/** White-hot: what a drone turns for the tenth of a second after it is hit. */
const FLASH = "vec3(7.0, 6.6, 6.2)";

/** An instanced lit hull: the per-instance attribute `flash` (0..1) burns it white-hot. */
export function swarmHull(o: HullOptions = {}): THREE.MeshStandardMaterial {
  const m = hullMat(0xffffff, o);
  m.vertexColors = true;
  patch(m, "swarm-hull", (shader) => {
    shader.vertexShader = after(
      after(shader.vertexShader, "common", "attribute float flash;\nvarying float vFlash;"),
      "color_vertex", "vFlash = flash;",
    );
    shader.fragmentShader = after(
      after(shader.fragmentShader, "common", "varying float vFlash;"),
      "emissivemap_fragment", `totalEmissiveRadiance += vFlash * ${FLASH};`,
    );
  });
  return m;
}

/**
 * An instanced glow mesh: the per-instance attribute `gains` holds the strength of
 * channels 0, 1 and 2 (x, y, z) and the white-hot flash (w).
 */
export function swarmGlow(o: GlowOptions = {}): THREE.MeshBasicMaterial {
  const m = glowMat(0xffffff, 1, o);
  m.vertexColors = true;
  patch(m, "swarm-glow", (shader) => {
    shader.vertexShader = after(
      after(shader.vertexShader, "common", "attribute float channel;\nattribute vec4 gains;"),
      "color_vertex", `vColor.rgb = mix(vColor.rgb * gains[int(channel + 0.5)], ${FLASH}, gains.w);`,
    );
  });
  return m;
}
