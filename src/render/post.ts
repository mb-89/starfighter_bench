// post.ts — the HDR chain (PLACEHOLDER: MSAA float target → bloom → tone-map).
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import type { Layer, PostFx, RenderCtx } from "./layer.ts";

export interface PostLayer extends Layer, PostFx {
  /** Draw the frame (scene.ts calls this last, and only when view.draw is set). */
  render(): void;
  /** Internal resolution scale in use (1 = native). */
  scale(): number;
}

export function createPost(ctx: RenderCtx): PostLayer {
  const { renderer, camera } = ctx;
  const scene = ctx.scene as THREE.Scene; // the stage's own layers are handed the real scene
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.85, 0.6, 1.0);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  return {
    name: "post",
    flash() {},
    hurt() {},
    shock() {},
    scale: () => 1,
    frame(view) {
      const { T } = view;
      bloom.strength = T.bloomStrength;
      bloom.radius = T.bloomRadius;
      bloom.threshold = T.bloomThreshold;
      renderer.toneMappingExposure = T.exposure;
    },
    resize(width, height, pixelRatio) {
      composer.setPixelRatio(pixelRatio);
      composer.setSize(width, height);
    },
    render() { composer.render(); },
    dispose() { bloom.dispose(); composer.dispose(); target.dispose(); },
  };
}
