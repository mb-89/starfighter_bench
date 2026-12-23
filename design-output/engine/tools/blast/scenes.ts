// scenes.ts — the four places of the explosions page: space, high over a planet, on its ground, inside a tunnel. All computed.
import * as THREE from "three";
import type { Surround, Sky, V3 } from "../../src/systems/blast/index.ts";
import { createSky, SUN_DIR } from "../../src/systems/sky/index.ts";
import { base } from "../../src/render/view.ts";
import { rng } from "../../src/core/math.ts";

export type PlaceId = "space" | "planet" | "ground" | "tunnel";
export interface Place { name: string; scene: THREE.Scene; /** drawn first, far away */ back?: THREE.Scene; sky: Sky; sun: THREE.DirectionalLight; at(p: V3, R: number): Surround; /** where an explosion goes that nobody has placed */ home(R: number): V3; /** a tap: the ray → a place, or null */ pick(ray: THREE.Ray, focus: THREE.Vector3): V3; low: number; update(cam: THREE.PerspectiveCamera): void }

const NOISE = `float h2(vec2 p){ p = fract(p*vec2(.1031,.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y)*p.x); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + vec2(1,1)), f.x), f.y); }
  float fb(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 6; i++) { s += a*vn(p); p = mat2(1.6,1.2,-1.2,1.6)*p + 3.7; a *= .5; } return s; }`;
/** Everything beyond: a dome with sky, clouds, and the sea or the desert below the horizon. */
function dome(kind: 0 | 1, sun: V3) {
  const s = new THREE.Scene(), m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthTest: false, depthWrite: false, uniforms: { uS: { value: new THREE.Vector3(...sun) }, uH: { value: 900 }, uAt: { value: new THREE.Vector3() } },
    vertexShader: "varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*mat4(mat3(viewMatrix))*vec4(position, 1.); gl_Position = p.xyww; }",
    fragmentShader: `varying vec3 vD; uniform vec3 uS, uAt; uniform float uH; ${NOISE}
      void main(){ vec3 d = normalize(vD); float y = d.y, sd = max(dot(d, uS), 0.); vec3 c;
        vec3 zen = ${kind ? "vec3(.20,.36,.62)" : "vec3(.10,.26,.58)"}, hor = ${kind ? "vec3(.86,.78,.66)" : "vec3(.72,.82,.90)"};
        c = mix(hor, zen, pow(clamp(y, 0., 1.), ${kind ? ".55" : ".42"})); c += vec3(1.,.85,.6)*(pow(sd, 900.)*6. + pow(sd, 24.)*.20);
        if (y > .01) { vec2 q = d.xz/(y + .12)*2.2; float f = smoothstep(.48, .60, fb(q + 7.))*smoothstep(.01, .22, y), l = fb(q + uS.xz*.12 + 7.); c = mix(c, mix(vec3(.66,.71,.78), vec3(1.), clamp(.9 - (l - .45)*2.2, 0., 1.)), f*.85); }
        ${kind ? "" : `if (y < 0.) { vec2 q = (uAt.xz + d.xz*(uH + uAt.y)/-y)*.001; float w = fb(q*9.)*.6 + fb(q*70.)*.4, haze = exp(y*9.); vec3 sea = mix(vec3(.02,.13,.24), vec3(.08,.30,.42), w); vec3 n = normalize(vec3(vn(q*420.) - .5, 5., vn(q*420. + 9.) - .5)); sea += vec3(1.,.9,.7)*pow(max(dot(reflect(d, n), uS), 0.), 90.)*.7; float land = smoothstep(.50, .515, fb(q*.7 + 3.1)); sea = mix(sea, mix(vec3(.30,.34,.18), vec3(.50,.45,.32), fb(q*14.)), land); float cl = smoothstep(.54, .66, fb(q*1.9 + 11.)); sea = mix(sea, vec3(.93,.95,.98), cl*.9); c = mix(sea, hor, haze); }`}
        gl_FragColor = vec4(c, 1.); }` }));
  m.frustumCulled = false; s.add(m); return { s, m };
}
const none = () => {};
const lit = (sc: THREE.Scene, dir: V3, sun: number, sunG: number, sky: number, ground: number, amb: number) => { const l = new THREE.DirectionalLight(sun, sunG); l.position.set(...dir).multiplyScalar(100); sc.add(l, l.target, new THREE.HemisphereLight(sky, ground, amb)); return l; };
const planeAt = (ray: THREE.Ray, f: THREE.Vector3): V3 => { const p = new THREE.Vector3(); return ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(ray.direction.clone().negate(), f), p) ? [p.x, p.y, p.z] : [f.x, f.y, f.z]; };

function space(): Place {
  const back = new THREE.Scene(), sky = createSky("photo"), scene = new THREE.Scene(); back.add(sky.object); const v = base(); sky.update(v);
  return { name: "Space", scene, back, sun: lit(scene, SUN_DIR, 0xfff1dc, 2.8, 0x506088, 0x0a0c12, 0.5), sky: { sun: SUN_DIR, sunC: [1, 0.95, 0.86], sky: [0.02, 0.025, 0.035], ground: [0, 0, 0] }, at: () => ({ air: 0, g: 0 }), home: () => [0, 0, 0], pick: planeAt, low: -1e9, update: none };
}
function planet(): Place {
  const dir: V3 = [0.55, 0.5, -0.67], d = dome(0, dir), scene = new THREE.Scene();
  return { name: "Over a planet", scene, back: d.s, sun: lit(scene, dir, 0xfff2dc, 3, 0xa9c4ea, 0x50606c, 1.6), sky: { sun: dir, sunC: [1.05, 0.98, 0.86], sky: [0.34, 0.44, 0.58], ground: [0.14, 0.2, 0.26] }, at: () => ({ air: 1, g: 9.81, damp: 1 }), home: () => [0, 0, 0], pick: planeAt, low: -800, update(c) { (d.m.material as THREE.ShaderMaterial).uniforms.uAt.value.copy(c.position); } };
}
function ground(): Place {
  const dir: V3 = [-0.62, 0.52, -0.42], d = dome(1, dir), scene = new THREE.Scene(), r = rng(12); scene.fog = new THREE.Fog(0xdbc9ad, 400, 9000);
  const S = 24000, n = 200, g = new THREE.PlaneGeometry(2, 2, n, n).rotateX(-Math.PI / 2), p = g.getAttribute("position"), hill = (x: number, z: number) => { const D = Math.hypot(x, z), k = Math.min(1, Math.max(0, (D - 1500) / 5000)); return k * k * (260 + 420 * Math.sin(x * 0.0011 + 1) * Math.cos(z * 0.0013 + 2) + 160 * Math.sin(x * 0.0031 + z * 0.002)); };
  for (let i = 0; i < p.count; i++) { const f = (q: number) => Math.sign(q) * Math.abs(q) ** 2.2 * S / 2, x = f(p.getX(i)), z = f(p.getZ(i)); p.setXYZ(i, x, Math.max(0, hill(x, z)), z); } g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }); mat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWp;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWp = position;"); s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vWp; ${NOISE}`).replace("#include <color_fragment>", "float a1 = fb(vWp.xz*.05), a2 = fb(vWp.xz*.7), a3 = fb(vWp.xz*.004), cr = smoothstep(.02, .0, abs(vn(vWp.xz*.35) - .5))*smoothstep(260., 40., length(vWp - cameraPosition)); diffuseColor.rgb = mix(vec3(.50,.34,.21), vec3(.70,.52,.35), a1*.6 + a2*.5) * (.78 + .5*a3) * (1. - .28*cr);"); };
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; scene.add(m);
  // rocks and a few tall pillars, to tell the size by and to stand before and behind the smoke
  const rock = new THREE.IcosahedronGeometry(1, 2), q = rock.getAttribute("position"); for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), k = 0.8 + 0.3 * Math.sin(x * 4.1 + 1) * Math.sin(y * 3.7 + 2) * Math.sin(z * 4.3) + 0.12 * Math.sin(x * 9 + z * 11); q.setXYZ(i, x * k, y * k, z * k); } rock.computeVertexNormals();
  const im = new THREE.InstancedMesh(rock, new THREE.MeshStandardMaterial({ color: 0x9a7350, roughness: 1, flatShading: true }), 240), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  for (let i = 0; i < 240; i++) { let an = r() * 6.283; const tall = i % 12 === 0, R = (tall ? 60 : 16) + r() ** 2 * 700; if (tall && R < 320 && Math.cos(an - 1.02) > 0.2) an += Math.PI; const s = (tall ? 3.5 + r() * 4 : 0.5 + r() ** 3 * 4) * (1 + R / 260), x = Math.cos(an) * R, z = Math.sin(an) * R; M.compose(new THREE.Vector3(x, tall ? s * 1.6 : s * 0.15, z), Q.setFromEuler(E.set(tall ? 0 : r() * 3, r() * 6, tall ? 0 : r() * 3)), new THREE.Vector3(s, tall ? s * 3.2 : s * 0.75, s)); im.setMatrixAt(i, M); }
  im.castShadow = im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
  const sun = lit(scene, dir, 0xffe9c8, 3.4, 0xa8bede, 0x8a6a4a, 1.3); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  const pick = (ray: THREE.Ray, f: THREE.Vector3): V3 => { const p = new THREE.Vector3(); if (ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p) && p.distanceTo(ray.origin) < 3000) return [p.x, 0, p.z]; return planeAt(ray, f); };
  return { name: "On the ground", scene, back: d.s, sun, sky: { sun: dir, sunC: [1.05, 0.94, 0.76], sky: [0.38, 0.42, 0.5], ground: [0.26, 0.19, 0.13] }, at: (q) => ({ air: 1, g: 9.81, damp: 0.12, dust: [0.42, 0.31, 0.21], wall: { n: [0, 1, 0], h: Math.max(0.05, q[1]) } }), home: (R) => [0, R * 0.35, 0], pick, low: 1, update(c) { const k = Math.max(60, c.position.length() * 1.1); sun.position.set(...dir).multiplyScalar(k * 2); Object.assign(sun.shadow.camera, { left: -k, right: k, top: k, bottom: -k, near: 1, far: k * 5 }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.normalBias = k * 0.0015; } };
}
export const TUBE = 11;
function tunnel(): Place {
  const scene = new THREE.Scene(), L = 900, mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, metalness: 0.25, side: THREE.BackSide });
  mat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWp;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWp = position;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vWp; ${NOISE}\nfloat lampOn;`).replace("#include <color_fragment>", `vec2 q = vec2(atan(vWp.y, vWp.x)/6.28318*12., vWp.z/6.), c = floor(q), f = fract(q); vec2 w = fwidth(q); float seam = max(1. - smoothstep(.012, .012 + w.x*1.5, min(f.x, 1. - f.x)), 1. - smoothstep(.012, .012 + w.y*1.5, min(f.y, 1. - f.y))); float t = h2(c + 3.); diffuseColor.rgb = mix(vec3(.20,.215,.235), vec3(.30,.31,.33), t)*(.8 + .4*vn(vWp.xz*1.7 + vWp.y)) * (1. - .7*seam); if (mod(c.y, 4.) < 1.) diffuseColor.rgb *= .55; lampOn = (mod(c.x, 6.) == 1. ? 1. : 0.)*step(.35, f.x)*step(f.x, .65)*step(.12, f.y)*step(f.y, .88)*step(1., mod(c.y, 2.));`).replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += vec3(.75,.86,1.)*lampOn*.9;"); };
  scene.add(new THREE.Mesh(new THREE.CylinderGeometry(TUBE, TUBE, L, 72, 60, true).rotateX(Math.PI / 2), mat)); scene.fog = new THREE.Fog(0x07090c, 60, 420); scene.background = new THREE.Color(0x07090c);
  const rib = new THREE.InstancedMesh(new THREE.TorusGeometry(TUBE - 0.15, 0.45, 6, 60), new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: 0.6, metalness: 0.5 }), 38), M = new THREE.Matrix4(); for (let i = 0; i < 38; i++) rib.setMatrixAt(i, M.makeTranslation(0, 0, (i - 19) * 24 + 12)); rib.frustumCulled = false; scene.add(rib);
  const sun = lit(scene, [0.1, 1, 0.1], 0xcfe0ff, 0.35, 0xa8bcd8, 0x5b6470, 1.5);
  const pick = (ray: THREE.Ray, f: THREE.Vector3): V3 => { const p = planeAt(ray, f), r = Math.hypot(p[0], p[1]), k = Math.min(1, (TUBE * 0.7) / Math.max(r, 1e-3)); return [p[0] * k, p[1] * k, Math.max(-300, Math.min(300, p[2]))]; };
  return { name: "In a tunnel", scene, sun, sky: { sun: [0.1, 1, 0.1], sunC: [0.12, 0.14, 0.17], sky: [0.13, 0.15, 0.18], ground: [0.1, 0.11, 0.13] }, at: () => ({ air: 1, g: 9.81, pipe: { dir: [0, 0, 1], r: TUBE * 0.985 }, dust: [0.3, 0.3, 0.3] }), home: () => [0, 0, 0], pick, low: -TUBE * 0.75, update: none };
}
export const PLACES: Record<PlaceId, () => Place> = { space, planet, ground, tunnel };
