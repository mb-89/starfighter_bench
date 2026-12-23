// rocks.ts — asteroids: a few seeded shapes (a ball pushed about by noise, with craters cut
// in), and a material that decides cracks, dust and craters per pixel.
import * as THREE from "three";
import { rng } from "../../core/math.ts";

export function rockGeometry(seed: number, detail = 10): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position as THREE.BufferAttribute, r = rng(seed * 31 + 5), v = new THREE.Vector3();
  const waves = Array.from({ length: 16 }, (_, i) => { const f = i < 5 ? 1.2 + r() * 1.4 : 3 + r() * 6; return { k: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(f), a: (i < 5 ? 0.15 : 0.03) * (0.5 + r()), ph: r() * 6.28 }; });
  const pits = Array.from({ length: 11 }, () => ({ c: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), R: 0.12 + r() * r() * 0.5 }));
  const cuts = Array.from({ length: 6 }, () => ({ n: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), d: 0.72 + r() * 0.25 }));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); const n = v.clone(); let R = 1;
    for (const w of waves) R += w.a * Math.sin(n.dot(w.k) * 2.2 + w.ph);
    for (const q of cuts) { const c = n.dot(q.n); if (c > 0.05) R = Math.min(R, q.d / c + 0.02 * Math.sin(n.x * 30) * 0.3); }
    for (const q of pits) { const d = n.distanceTo(q.c) / q.R; if (d < 1.25) R += q.R * (d < 1 ? -0.28 * (1 - d * d) + 0.05 : 0.05 * (1.25 - d) * 4); }
    p.setXYZ(i, n.x * R, n.y * R, n.z * R);
  }
  // smooth over shallow angles, sharp where the rock broke: with few triangles it would look like clay or like a crystal
  g.deleteAttribute("uv"); const at = new Map<string, THREE.Vector3[]>(), key: string[] = [], face: THREE.Vector3[] = [], q = [v, new THREE.Vector3(), new THREE.Vector3()], nor = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 3) {
    q.forEach((c, j) => { c.fromBufferAttribute(p, i + j); key.push(`${c.x.toFixed(4)},${c.y.toFixed(4)},${c.z.toFixed(4)}`); });
    const n = q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0])); face.push(n); for (let j = 0; j < 3; j++) { const k = at.get(key[i + j]); if (k) k.push(n); else at.set(key[i + j], [n]); }
  }
  const sum = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { const n = face[(i / 3) | 0], l = n.length(); sum.set(0, 0, 0); for (const o of at.get(key[i])!) if (o.dot(n) > 0.86 * l * o.length()) sum.add(o); sum.normalize().toArray(nor, i * 3); }
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  return g;
}

export function rockMaterial(): THREE.Material {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.05, roughness: 0.95 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vO; varying float vS; varying mat3 vR;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvO = position; mat3 rk = mat3(instanceMatrix); vS = length(rk[0]); vR = mat3(normalize(rk[0]), normalize(rk[1]), normalize(rk[2]));");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", /* glsl */ `#include <common>
      varying vec3 vO; varying float vS; varying mat3 vR;
      vec3 rh(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p, p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx)*2.-1.; }
      vec4 rn(vec3 x){ vec3 i = floor(x), f = x - i, u = f*f*f*(f*(f*6.-15.)+10.), du = 30.*f*f*(f*(f-2.)+1.);
        vec3 ga=rh(i),gb=rh(i+vec3(1,0,0)),gc=rh(i+vec3(0,1,0)),gd=rh(i+vec3(1,1,0)),ge=rh(i+vec3(0,0,1)),gf=rh(i+vec3(1,0,1)),gg=rh(i+vec3(0,1,1)),gh=rh(i+vec3(1,1,1));
        float a=dot(ga,f),b=dot(gb,f-vec3(1,0,0)),c=dot(gc,f-vec3(0,1,0)),d=dot(gd,f-vec3(1,1,0)),e=dot(ge,f-vec3(0,0,1)),g=dot(gf,f-vec3(1,0,1)),h=dot(gg,f-vec3(0,1,1)),k=dot(gh,f-vec3(1,1,1));
        float k1=b-a,k2=c-a,k3=e-a,k4=a-b-c+d,k5=a-c-e+h,k6=a-b-e+g,k7=-a+b+c-d+e-g-h+k;
        return vec4(a+u.x*k1+u.y*k2+u.z*k3+u.x*u.y*k4+u.y*u.z*k5+u.z*u.x*k6+u.x*u.y*u.z*k7, ga+u.x*(gb-ga)+u.y*(gc-ga)+u.z*(ge-ga)+u.x*u.y*(ga-gb-gc+gd)+u.y*u.z*(ga-gc-ge+gg)+u.z*u.x*(ga-gb-ge+gf)+u.x*u.y*u.z*(-ga+gb+gc-gd+ge-gf-gg+gh)+du*(vec3(k1,k2,k3)+u.yzx*vec3(k4,k5,k6)+u.zxy*vec3(k6,k4,k5)+u.yzx*u.zxy*k7)); }
      vec3 rGrad; float rTone;`)
      .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
        vec3 q = vO*vS*.34; float fw = length(fwidth(q)); vec4 s = vec4(0.); float f = 1., a = 1.;
        for (int i = 0; i < 6; i++){ float vis = clamp(1.8 - f*fw*3.6, 0., 1.); if (vis <= 0.) break; vec4 n = rn(q*f + 3.1); s += vec4(n.x*a, n.yzw*a*f)*vis; f *= 2.17; a *= .5; }
        rGrad = s.yzw; rTone = s.x;
        float crack = 1. - smoothstep(0., .02 + fw*1.5, abs(rn(q*.8 + rn(q*1.7).x*.7 + 9.).x)); 
        diffuseColor.rgb = mix(vec3(.105,.092,.085), vec3(.30,.265,.235), clamp(.5 + s.x*.9, 0., 1.)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.36,.27,.19), smoothstep(.25,.5, rn(q*.33+20.).x + s.x*.2)*.5); diffuseColor.rgb *= 1. - crack*.55;`)
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n{ vec3 gw = mat3(viewMatrix) * (vR * rGrad); normal = normalize(normal - (gw - normal*dot(gw, normal))*.55); }");
  };
  m.customProgramCacheKey = () => "rock-v1";
  return m;
}
