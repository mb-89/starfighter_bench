// glsl.ts — the few lines of shader every effect in this folder shares.
//
// The effects draw with their own small shaders (instanced, simulated on the
// GPU), so they do not get three's material chunks for free. Two things have to
// behave like the rest of the picture anyway:
//   • the scene's fog — whatever kind the stage sets up, a distant glow has to
//     sink into the same haze as the hulls around it;
//   • the lens — a sprite never gets thinner than a pixel or so (distant sparks
//     would shimmer in and out of existence), and never smears across the screen
//     when it passes right in front of the camera.
import * as THREE from "three";

/** Declares the scene fog for a vertex or fragment shader, plus fogAmount(viewDepth) → 0 clear … 1 lost in the haze. */
export const FOG_PARS = /* glsl */ `
#ifdef USE_FOG
  uniform vec3 fogColor;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif
float fogAmount(float depth) {
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      return 1.0 - exp(-fogDensity * fogDensity * depth * depth);
    #else
      return smoothstep(fogNear, fogFar, depth);
    #endif
  #else
    return 0.0;
  #endif
}
`;

/** The uniforms three fills in for a ShaderMaterial created with `fog: true`. */
export function fogUniforms(): Record<string, THREE.IUniform> {
  return THREE.UniformsUtils.clone(THREE.UniformsLib.fog);
}

/** 2 / (drawing-buffer height): with projectionMatrix[1][1] it turns a view depth into "world units per pixel". */
export function pixelScale(size: { height: number; pixelRatio: number }): number {
  return 2 / Math.max(1, size.height * size.pixelRatio);
}
