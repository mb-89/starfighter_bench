// materials.ts — the two material families the whole picture is made of.
//
//   hullMat  lit, faceted plating. Under the scene's lights a white hull lands
//            just under 1.0, so it never blooms by accident.
//   glowMat  self-lit HDR colour for everything that emits: engines, tracers,
//            enemy eyes, the reactor core. `glow` 1 = plain colour, 3+ = blooms.
//
// Keep to these and the bloom stays calibrated across every model and effect.
import * as THREE from "three";

export interface HullOptions {
  rough?: number; // default 0.62
  metal?: number; // default 0.35
  /** Self-lit panels on a lit hull (running lights): colour + HDR strength. */
  emissive?: number;
  emissiveGlow?: number;
  flat?: boolean; // faceted shading (default true)
}

export function hullMat(color: number, o: HullOptions = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness: o.rough ?? 0.62,
    metalness: o.metal ?? 0.35,
    flatShading: o.flat ?? true,
  });
  if (o.emissive !== undefined) {
    m.emissive = new THREE.Color(o.emissive);
    m.emissiveIntensity = o.emissiveGlow ?? 2;
  }
  return m;
}

export interface GlowOptions {
  additive?: boolean; // add onto what is behind it (default false = opaque)
  opacity?: number;
  doubleSided?: boolean;
  depthWrite?: boolean;
  fog?: boolean; // default true: distant glows sink into the haze like everything else
}

export function glowMat(color: number, glow = 3, o: GlowOptions = {}): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(glow),
    transparent: o.additive === true || (o.opacity ?? 1) < 1,
    opacity: o.opacity ?? 1,
    blending: o.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    depthWrite: o.depthWrite ?? !o.additive,
    side: o.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    fog: o.fog ?? true,
  });
  return m;
}

/** Set an existing glow material's colour × strength without allocating. */
export function setGlow(m: THREE.MeshBasicMaterial, color: number, glow: number): void {
  m.color.setHex(color).multiplyScalar(glow);
}
