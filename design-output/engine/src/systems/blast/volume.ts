// volume.ts — the body of an explosion: fire, smoke, dust, or in space the gas. One quad for each, over just the pixels it can
// cover; behind every pixel the line of sight is walked in steps through the fluid's table (fluid.ts), its edge broken up by
// billows that are carried along with the gas (stuff.ts). Fire shines by its temperature, smoke is lit by the sun, the sky
// and the fire in it. It is drawn into a smaller picture of its own and laid over the scene afterwards (index.ts).
import * as THREE from "three";
import { BOX, NR, NT, NZ, CASES } from "./fluid.ts";
import { HOT0, HOT1 } from "./stuff.ts";

export const MAX = 160, VECS = 8;
const boxes = BOX.map((b) => `vec3(${b.r.toFixed(3)}, ${b.z0.toFixed(3)}, ${(b.z1 - b.z0).toFixed(3)})`).join(", ");

export function createVolume(shared: Record<string, THREE.IUniform>) {
  const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  const data = new THREE.InstancedInterleavedBuffer(new Float32Array(MAX * VECS * 4), VECS * 4, 1); data.setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < VECS; i++) geo.setAttribute(`i${i}`, new THREE.InterleavedBufferAttribute(data, 4, i * 4));
  const mat = new THREE.ShaderMaterial({
    uniforms: shared, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      attribute vec4 i0, i1, i2, i3, i4, i5, i6, i7;
      flat varying vec4 a0, a2, a3, a5, a6, a7; flat varying vec3 e1, e2, e3, vO, vLo; flat varying float vCase, vSteps, vRm; varying vec3 vW;
      uniform float uSteps, uPixH;
      void main(){
        a0 = i0; a2 = i2; a3 = i3; a5 = i5; a6 = i6; a7 = i7; vCase = i1.w; e3 = i1.xyz; e1 = normalize(cross(e3, abs(e3.y) < .9 ? vec3(0.,1.,0.) : vec3(1.,0.,0.))); { float q = i4.w, k = cos(q), n = sin(q); if (e3.y > .9) e1 = vec3(e1.x*k + e1.z*n, 0., -e1.x*n + e1.z*k); } e2 = cross(e3, e1); // (it stands in the world, however you turn)
        // the cylinder it fits in, and the ball round that
        vRm = i4.x; vLo = vec3(i4.x, i4.y, i4.z); float R = i0.w; vec3 c = i0.xyz + e3*(i4.y + i4.z)*.5*R; float rad = length(vec2(i4.x, (i4.z - i4.y)*.5))*R*1.02;
        vec3 d = c - cameraPosition; float L = length(d);
        vO = (cameraPosition - i0.xyz)/R; vO = vec3(dot(vO, e1), dot(vO, e2), dot(vO, e3));
        float px = rad/max(L, rad)*uPixH; vSteps = max(5., clamp(7. + px*.30, 8., i1.w > 2.5 ? uSteps*.6 : uSteps)*i5.y); // (thin gas needs fewer)
        vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), f = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
        if (L < rad*1.08) { gl_Position = vec4(position.xy, 0., 1.); vW = f + r*position.x/projectionMatrix[0][0] + u*position.y/projectionMatrix[1][1]; return; }
        d /= L; vec3 s = normalize(cross(d, u)), t = cross(s, d); float q = rad/sqrt(1. - rad*rad/(L*L));
        vW = d*L + (s*position.x + t*position.y)*q; gl_Position = projectionMatrix*viewMatrix*vec4(cameraPosition + vW, 1.);
      }`,
    fragmentShader: /* glsl */ `
      precision highp sampler3D;
      flat varying vec4 a0, a2, a3, a5, a6, a7; flat varying vec3 e1, e2, e3, vO, vLo; flat varying float vCase, vSteps, vRm; varying vec3 vW;
      uniform sampler3D tA, tB, tN; uniform sampler2D tHot, tDepth; uniform vec2 uSize, uNF; uniform vec3 uSun, uSunC, uSky, uGround, uFwd; uniform float uLean;
      const vec3 BOXES[3] = vec3[3](${boxes});
      vec3 hot(float K){ return texture2D(tHot, vec2((K - ${HOT0}.)/${HOT1 - HOT0}., .5)).rgb * smoothstep(${HOT0}., ${HOT0 + 150}., K); }
      vec4 table(sampler3D t, vec3 B, float r, float z){ vec2 q = vec2(r/B.x, (z - B.y)/B.z); if (q.x > 1. || q.y > 1. || q.y < 0.) return vec4(0.); q = clamp(q, vec2(${(0.5 / NR).toFixed(5)}, ${(0.5 / NZ).toFixed(5)}), vec2(${(1 - 0.5 / NR).toFixed(5)}, ${(1 - 0.5 / NZ).toFixed(5)})); return texture(t, vec3(q, a2.x)); }
      float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056, .00583715)))); }
      void main(){
        vec3 w = normalize(vW), rd = vec3(dot(w, e1), dot(w, e2), dot(w, e3)), ro = vO; vec2 uv = gl_FragCoord.xy/uSize;
        float zd = texture2D(tDepth, uv).r*2. - 1., far = 2.*uNF.x*uNF.y/(uNF.y + uNF.x - zd*(uNF.y - uNF.x))/max(dot(w, uFwd), 1e-3)/a0.w;
        bool space = vCase > 2.5;
        // in and out of the cylinder (in space: the ball)
        float t0, t1;
        if (space) { float b = dot(ro, rd), c = dot(ro, ro) - vRm*vRm, h = b*b - c; if (h < 0.) discard; h = sqrt(h); t0 = -b - h; t1 = -b + h; if (a7.x < 50.) { float k = (-a7.x - ro.z)/rd.z; if (rd.z < 0.) t1 = min(t1, k); else t0 = max(t0, k); } }
        else {
          float A = dot(rd.xy, rd.xy), b = dot(ro.xy, rd.xy)/max(A, 1e-6), c = (dot(ro.xy, ro.xy) - vRm*vRm)/max(A, 1e-6), h = b*b - c; if (h < 0.) discard; h = sqrt(h);
          vec2 z = (vLo.yz - ro.z)/(abs(rd.z) < 1e-5 ? 1e-5 : rd.z); t0 = max(-b - h, min(z.x, z.y)); t1 = min(-b + h, max(z.x, z.y));
        }
        t0 = max(t0, 0.); t1 = min(t1, far); if (t1 <= t0) discard;
        vec3 sun = vec3(dot(uSun, e1), dot(uSun, e2), dot(uSun, e3)), sky = vec3(dot(vec3(0.,1.,0.), e1), dot(vec3(0.,1.,0.), e2), e3.y);
        float N = ceil(clamp(vSteps*(t1 - t0)/(vRm*1.6), 5., vSteps)), dt = (t1 - t0)/N, t = t0 + dt*(space ? .35 + .3*ign(gl_FragCoord.xy) : .25 + .5*ign(gl_FragCoord.xy)), tr = 1.; vec3 L = vec3(0.);
        vec3 seed = vec3(a2.w, fract(a2.w*7.31), fract(a2.w*3.77)); float erode = a2.z;
        if (space) {
          // the gas flies straight out: a clump stays where it is in the picture, and the picture grows. Threads run outwards.
          for (float i = 0.; i < N; i++, t += dt) {
            vec3 p = ro + rd*t; float r = length(p); vec3 d = p/max(r, 1e-4);
            float lobe = texture(tN, d*.21 + seed).a, front = .34 + .66*smoothstep(.15, .85, lobe), q = r/front; if (q > 1.) continue;
            // threads that run outwards, and clumps in them
            vec4 n = texture(tN, d*(.62 + .05*r)*a7.z + seed.yzx); float th = texture(tN, d*1.9*a7.z + r*.05 + seed.zxy).a, cl = texture(tN, p*.8 + seed).a, m = n.a*.45 + th*.40 + cl*.30;
            float shell = smoothstep(.1, .75, q)*(1. - smoothstep(.86, 1., q)), core = exp(-q*q*7.), den = pow(smoothstep(erode, erode + .42, m), 2.)*(shell*1.5 + core*1.3 + .25*(1. - q));
            if (den < .003) continue;
            float s = den*a3.y; vec3 e = hot(a3.z*(1.12 - .55*q)*(.72 + .5*th))*a3.x;
            float lit = .35 + .65*clamp(.5 + .5*dot(d, sun) + (dot(n.rgb - .5, sun))*1.2, 0., 1.);
            vec3 c = e + a6.rgb*(uSunC*lit*.36 + uSky*.3)*a7.y; float k = 1. - exp(-s*dt); L += tr*k*c; tr *= 1. - k; if (tr < .02) break;
          }
        } else {
          int cs = int(vCase + .5); vec3 B = BOXES[cs]; bool pipe = cs == 2; float st = pipe ? a3.w : 1., fz = a7.y; vec3 lamp = vec3(0., 0., a5.x);
          float close = dt*.36, go = dt, keep = 0.; // long steps through what is empty; where something begins, one step back and on in short ones
          for (float i = 0.; i < N*2.; i++, t += go) {
            if (t > t1) break; go = keep > 0. ? close : dt; keep--;
            vec3 p = ro + rd*t; float side = 1.;
            if (pipe) { side = p.z < 0. ? -1. : 1.; p.z = abs(p.z)/st; vec4 w1 = texture(tN, vec3(p.xy*.23, .5 + side*.21 + a2.y*.02) + seed); p.z += (w1.a - .45)*3.2*smoothstep(0., .5, a2.y)*min(1., p.z) + .5*length(p.xy)*length(p.xy)*min(1., a2.y*2.); }
            else { // no two alike: it is bent and pulled a little, more so the longer it lasts
              float k = .10 + .05*min(a2.y, 4.); p.xy += k*vec2(sin(p.z*1.7 + a2.w*40.) + .6*sin(p.y*2.9 + a2.w*23.), cos(p.z*1.4 + a2.w*31.) + .6*sin(p.x*3.1 + a2.w*57.)); p.xy -= a6.w*vec2(cos(a2.w*50.), sin(a2.w*50.))*max(p.z, 0.); p.xy *= 1. + .16*sin(2.*atan(p.y, p.x) + a2.w*70.); p *= .93; }
            float r = length(p.xy); if (pipe) r = min(r, .985); vec4 a = table(tA, B, r, p.z); if (a.x + a.z < .012) continue;
            vec4 b = table(tB, B, r, p.z); vec2 o = p.xy/max(r, 1e-3);
            vec3 q1 = vec3(o*max(r + b.x, 0.), (p.z + b.y)*side), q2 = vec3(o*max(r + b.z, 0.), (p.z + b.w)*side); float f = (pipe ? .62 : .50)*a7.z, f1 = f*(a2.y < 1.1 ? a7.w : 1.), f2 = f*(a2.y < .55 ? a7.w : 1.); // (while it still carries its first pattern, laid down when it was small)
            vec4 n1 = texture(tN, q1*f1 + seed), n2 = texture(tN, q2*f2 + seed.zxy), n = mix(n1, n2, a5.z); n.rgb -= .5;
            vec3 q3 = a5.z < .5 ? q1 : q2; vec4 m = texture(tN, q3*(a5.z < .5 ? f1 : f2)*fz + seed.yzx); float h = (n.a - .5)/sqrt(a5.z*a5.z + (1. - a5.z)*(1. - a5.z)) + (m.a - .5)*.55, lump = clamp(.5 + h, 0., 1.), dusty = a.z/(a.x + a.z);
            // the billows stand out of it and leave creases between them: what is here comes from farther out
            vec2 out2 = pipe ? vec2(0., 1.) : normalize(vec2(r, p.z - a5.x) + 1e-4); float dig = (1. - lump)*(pipe ? .85 : .46)*(1. - .8*dusty); a = table(tA, B, r + out2.x*dig, p.z + out2.y*dig); float base = a.x + a.z;
            float cover = clamp(base*1.5, 0., 1.), den = smoothstep(.02, .20, cover - (1. - lump)*(.12 + .42*dusty + erode) - erode*.45);
            if (den < .004) continue;
            if (keep <= 0. && i > 0.) { keep = 6.; t -= dt; go = close; continue; } keep = 3.;
            float s = den*a3.y*(.35 + base); dusty = a.z/max(base, 1e-3);
            // the fire: hotter in the thick of a billow, a dark skin in the creases between them
            float K = a3.z*pow(max(a.y, 0.), .45)*(.44 + .74*smoothstep(.15, .85, lump)); vec3 e = hot(K)*a3.x*smoothstep(.02, .10, a.y);
            // the light: how much smoke lies towards the sun, the billow's own slope, the sky, and the fire itself
            vec3 pl = pipe ? p : p + sun*.22; float sh = pipe ? 1. : 0.; if (!pipe) { vec4 s1 = table(tA, B, length(pl.xy), pl.z); pl = p + sun*.6; vec4 s2 = table(tA, B, length(pl.xy), pl.z); sh = exp(-(s1.x + s1.z)*2.2 - (s2.x + s2.z)*2.2); }
            vec3 g = n.rgb + (m.rgb - .5)*.5; float rel = clamp(.55 - dot(g, sun)*2.6, 0., 1.7)*(.45 + .75*lump), sr = clamp(.6 - dot(g, sky)*1.5, .1, 1.5)*(.4 + .8*lump);
            vec3 ld = lamp - p; float lp = a4lamp(ld, g);
            vec3 col = mix(a6.rgb, a7Dust(), dusty), c = col*(uSunC*sh*rel + (uSky*(.35 + .65*a.w)*sr + uGround*(.25*(1.2 - sr)))*(.45 + .55*a.w)) + col*a5w()*lp;
            float k = 1. - exp(-s*go); L += tr*k*(c + e); tr *= 1. - k; if (tr < .02) { tr = 0.; break; }
          }
        }
        float al = 1. - tr; if (al < .003) discard;
        gl_FragColor = vec4(pow(max(L/al, 0.), vec3(1./2.2))*al, al);
      }`.replace("a4lamp(ld, g)", "(.45 + .55*clamp(.5 - dot(normalize(ld), g)*1.6, 0., 1.4))/(.35 + dot(ld, ld))").replace("a5w()", "vFire").replace("a7Dust()", "uDust").replace("uniform float uLean;", "uniform vec3 uDust; flat varying vec3 vFire;"),
  });
  mat.vertexShader = mat.vertexShader.replace("uniform float uSteps", "flat varying vec3 vFire; uniform sampler2D tHot; uniform float uSteps").replace("vRm = i4.x;", `vFire = texture2D(tHot, vec2((i3.z*.8 - ${HOT0}.)/${HOT1 - HOT0}., .5)).rgb*i5.w; vRm = i4.x;`);
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false;
  return { mesh, data: data.array as Float32Array, set(n: number) { geo.instanceCount = n; mesh.visible = n > 0; data.clearUpdateRanges(); data.addUpdateRange(0, n * VECS * 4); data.needsUpdate = true; } };
}
export { NT, CASES };
