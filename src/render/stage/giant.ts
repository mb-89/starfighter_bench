// giant.ts — the ringed gas giant, as geometry in a shader.
//
// It is drawn analytically (a ray against a sphere and a plane), not from a
// texture: the limb and the ring edges stay razor sharp at any resolution, and
// the lighting is real — the crescent faces the sun wherever the sky has wheeled
// to, the rings throw a shadow band across the daylight, and the planet's own
// shadow cuts the rings behind it.
//
// Everything here lives in the SKY FRAME with the eye at the origin and the
// planet's centre one unit away, so its radius is the sine of its apparent size.
// The sky shader draws it; the star shader uses the same maths to hide the stars
// behind it.
import * as THREE from "three";

const DEGREES = Math.PI / 180;

/** Where the giant hangs at the middle of a sortie: low and to the right of the forward view. */
const TOWARD = new THREE.Vector3(0.576, -0.261, -0.775).normalize();
const APPARENT_RADIUS = 11 * DEGREES;
/** How far the rings are opened toward the eye, and how far they lean on screen. */
const RING_OPEN = 14 * DEGREES;
const RING_LEAN = -15 * DEGREES;

function ringAxis(): THREE.Vector3 {
  const right = new THREE.Vector3().crossVectors(TOWARD, new THREE.Vector3(0, 1, 0)).normalize();
  const up = new THREE.Vector3().crossVectors(right, TOWARD);
  return up.multiplyScalar(Math.cos(RING_OPEN) * Math.cos(RING_LEAN))
    .addScaledVector(right, Math.cos(RING_OPEN) * Math.sin(RING_LEAN))
    .addScaledVector(TOWARD, -Math.sin(RING_OPEN))
    .normalize();
}

/** Uniforms shared by every shader that includes GIANT_GLSL (one object: both stay in step). */
export function giantUniforms(sunward: THREE.Vector3) {
  return {
    uGiant: { value: TOWARD.clone() },
    uGiantRadius: { value: Math.sin(APPARENT_RADIUS) },
    uAxis: { value: ringAxis() },
    uSunward: { value: sunward },
  };
}

export const GIANT_GLSL = /* glsl */ `
  uniform vec3 uGiant; // centre, one unit from the eye
  uniform float uGiantRadius;
  uniform vec3 uAxis; // the planet's spin axis = the rings' normal
  uniform vec3 uSunward;

  float ringBand(float rho, float from, float to, float soft) {
    return smoothstep(from - soft, from + soft, rho) * (1.0 - smoothstep(to - soft, to + soft, rho));
  }

  // How much ring there is at rho planet-radii from the centre: a faint inner
  // ring, the broad bright one, a gap, the outer ring — swelling and thinning
  // across their width, and all finely grooved.
  // blur = how much of rho one pixel spans (the grooves fade out before they alias).
  float ringDensity(float rho, float blur) {
    float soft = 0.01 + blur;
    float d = 0.42 * ringBand(rho, 1.26, 1.50, soft) + ringBand(rho, 1.54, 1.97, soft) + 0.66 * ringBand(rho, 2.05, 2.27, soft);
    d *= 0.74 + 0.26 * sin(rho * 13.0 + 0.6);
    float grooves = 0.5 + 0.5 * sin(rho * 88.0 + 1.7 * sin(rho * 21.0));
    return d * mix(1.0, 0.55 + 0.45 * grooves, clamp(1.0 - blur * 45.0, 0.0, 1.0));
  }

  float ringOpacity(float density) {
    return min(0.9, density * 0.85);
  }

  // Where a ray from the eye crosses the ring plane: xyz = that point relative
  // to the planet's centre, w = distance along the ray (≤ 0: it never does).
  vec4 ringCrossing(vec3 d) {
    float along = dot(d, uAxis);
    float t = dot(uGiant, uAxis) / (abs(along) < 1.0e-5 ? 1.0e-5 : along);
    return vec4(t * d - uGiant, t);
  }

  // How much light from direction d gets past the planet and its rings (0..1).
  float giantClear(vec3 d) {
    float b = dot(d, uGiant);
    float miss2 = dot(uGiant, uGiant) - b * b;
    if (b > 0.0 && miss2 < uGiantRadius * uGiantRadius) return 0.0;
    vec4 hit = ringCrossing(d);
    if (hit.w <= 0.0) return 1.0;
    return 1.0 - ringOpacity(ringDensity(length(hit.xyz) / uGiantRadius, 0.0));
  }
`;
