// fullscreen.ts — one triangle that covers the whole target, and a way to run a
// shader over it. Every step of the HDR chain (and the one-off sky bake) is
// "this material, into that target": this is the only plumbing they share.
import * as THREE from "three";

/** Vertex shader for every full-target pass: `vUv` runs 0..1, y up. */
export const FULLSCREEN_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export interface Fullscreen {
  /** Run `material` over every pixel of `target` (null = the canvas). `face` picks a cube face. */
  draw(material: THREE.Material, target: THREE.WebGLRenderTarget | null, face?: number): void;
}

export function createFullscreen(
  renderer: THREE.WebGLRenderer,
  own: <R extends { dispose(): void }>(resource: R) => R,
): Fullscreen {
  // one oversized triangle instead of a quad: no diagonal seam, no wasted vertex work
  const geometry = own(new THREE.BufferGeometry());
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mesh = new THREE.Mesh(geometry);
  mesh.frustumCulled = false;
  const camera = new THREE.Camera();
  return {
    draw(material, target, face = 0) {
      mesh.material = material;
      renderer.setRenderTarget(target, face);
      renderer.render(mesh, camera);
    },
  };
}

/** A pass material: no depth, no blending unless asked, and three's tone-map / colour-space hooks left out. */
export function passMaterial(
  fragmentShader: string,
  uniforms: Record<string, THREE.IUniform>,
  additive = false,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERTEX,
    fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    blending: additive ? THREE.CustomBlending : THREE.NoBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneFactor,
  });
}
