// shock.ts — the shock front in air. It does not shine: it bends what is behind it, whirls up dust where it runs over the
// ground, and in damp air a veil of mist hangs behind it for a moment. In a tunnel it is a wall that runs both ways.
import * as THREE from "three";
const MAX = 40;
export function createShocks(shared: Record<string, THREE.IUniform>) {
  const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  const V = 4, buf = new THREE.InstancedInterleavedBuffer(new Float32Array(MAX * V * 4), V * 4, 1); buf.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < V; i++) geo.setAttribute(`i${i}`, new THREE.InterleavedBufferAttribute(buf, 4, i * 4));
  const mat = new THREE.ShaderMaterial({ uniforms: shared, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      attribute vec4 i0, i1, i2, i3; flat varying vec4 a0, a1, a2, a3; varying vec3 vW;
      void main(){ a0 = i0; a1 = i1; a2 = i2; a3 = i3; vec3 d = i0.xyz - cameraPosition; float L = length(d), rad = i0.w*1.02; vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), f = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
        if (L < rad*1.08 || i1.w > 0.) { gl_Position = vec4(position.xy, 0., 1.); vW = f + r*position.x/projectionMatrix[0][0] + u*position.y/projectionMatrix[1][1]; return; }
        d /= L; vec3 s = normalize(cross(d, u)), t = cross(s, d); float q = rad/sqrt(1. - rad*rad/(L*L)); vW = d*L + (s*position.x + t*position.y)*q; gl_Position = projectionMatrix*viewMatrix*vec4(cameraPosition + vW, 1.); }`,
    fragmentShader: /* glsl */ `
      flat varying vec4 a0, a1, a2, a3; varying vec3 vW; uniform sampler2D tScene, tDepth; uniform vec2 uSize, uNF; uniform vec3 uFwd, uSun, uSunC, uSky; uniform mat4 uVP;
      float dist(vec2 uv, float c){ float z = texture2D(tDepth, uv).r*2. - 1.; return 2.*uNF.x*uNF.y/(uNF.y + uNF.x - z*(uNF.y - uNF.x))/max(c, 1e-3); }
      void main(){
        vec3 w = normalize(vW); vec2 uv = gl_FragCoord.xy/uSize; float far = dist(uv, dot(w, uFwd)), k = a2.x; vec3 bend = vec3(0.); float veil = 0., first = 0.; vec3 add = vec3(0.);
        vec3 o = cameraPosition - a0.xyz;
        if (a1.w > 0.) { // the tunnel: two flat fronts, a little bowed
          for (int i = 0; i < 2; i++) { vec3 n = a1.xyz*(i == 0 ? 1. : -1.); float dn = dot(w, n); if (abs(dn) < 1e-3) continue; float bow = 0.; float t = (a0.w - dot(o, n))/dn; if (t < 0.) continue; vec3 p = o + w*t, r = p - n*dot(p, n); float q = length(r)/a1.w; if (q > 1.1) continue; t = (a0.w - .35*a1.w*q*q - dot(o, n))/dn; if (t < 0. || t > far) continue; first = first == 0. ? t : min(first, t); bend += (length(r) > 1e-3 ? r/length(r) : vec3(0.))*k*.16*q*(1.2 - q); veil += .10*k; add += vec3(.10)*k*q*q; }
          if (first == 0.) discard;
        } else {
          float b = dot(o, w), c = dot(o, o) - a0.w*a0.w, h = b*b - c; if (h <= 0.) discard; h = sqrt(h); float s0 = -b - h, s1 = -b + h; if (s1 < 0. || s0 > far) discard; first = max(s0, .5);
          vec3 n = o + w*(-b); float bb = length(n), x = clamp(bb/a0.w, 0., 1.), e = 1. - x, th = a2.y; n /= max(bb, 1e-3);
          // the pressed air at the front turns light one way, the thin air behind it the other
          float g = exp(-e/th)/sqrt(e/th + .25) - .55*exp(-(e - 3.*th)*(e - 3.*th)/(6.*th*th)); bend = n*g*k*.045*(far > s1 ? 1. : .55)*step(0., s0 + 1e5);
          // the veil: a shell of mist behind the front, seen through its thickness
          float R1 = a0.w*(1. - th*1.2), R2 = a0.w*(1. - th*5.), H1 = R1*R1 - bb*bb, H2 = R2*R2 - bb*bb, chord = 2.*sqrt(max(H1, 0.)) - 2.*sqrt(max(H2, 0.)); if (far < s1) chord *= .5; veil = a2.z*(1. - exp(-chord/a0.w*1.6));
          add += vec3(.16, .16, .15)*k*exp(-e/(th*.5))*.5;
          // where it runs over the ground
          if (a3.w > 0.) { vec3 p = cameraPosition + w*far - a0.xyz; float d = length(p), q = (a0.w - d)/(a0.w*.16); if (q > 0. && far < 2e4) { float s = exp(-q*1.3)*smoothstep(0., .12, q)*k; float dust = min(.75, s*a3.w); add = mix(add, vec3(0.), dust); vec3 du = pow(a3.rgb*(uSunC*.55 + uSky*.8), vec3(1./2.2)); gl_FragColor = vec4(du*dust, dust); if (e > th*4. && a2.z < .01) return; veil = max(veil, 0.); add += du*dust; } }
        }
        vec3 to = cameraPosition + normalize(w + bend)*max(first, 1.)*1.0; vec4 q = uVP*vec4(to, 1.); vec2 uv2 = q.xy/q.w*.5 + .5; float mag = length((uv2 - uv)*uSize);
        uv2 = clamp(uv2, vec2(.001), vec2(.999)); if (dist(uv2, dot(w, uFwd)) < first) uv2 = uv; // not from what stands before it
        float al = clamp(mag*1.2 + max(add.r, 0.)*8., 0., 1.); al = max(al, veil); if (al < .004) discard;
        vec3 c = texture2D(tScene, uv2).rgb + add; c = mix(c, pow(uSunC*.42 + uSky*.7, vec3(1./2.2)), veil); gl_FragColor = vec4(c*al, al);
      }` });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; let n = 0; const a = buf.array as Float32Array;
  return { mesh, begin() { n = 0; }, add(v: number[]) { if (n < MAX) a.set(v, n++ * V * 4); }, end() { geo.instanceCount = n; mesh.visible = n > 0; buf.clearUpdateRanges(); buf.addUpdateRange(0, n * V * 4); buf.needsUpdate = true; return n; } };
}
