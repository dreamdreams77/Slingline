import * as THREE from 'three';
import { rng } from '../core/math';

/** Tileable value noise on an n×n lattice. */
function tileNoise(n: number, seed: number) {
  const r = rng(seed), g = Float32Array.from({ length: n * n }, () => r());
  return (x: number, y: number) => {
    x *= n; y *= n; const i = Math.floor(x), j = Math.floor(y); let f = x - i, h = y - j; f = f * f * (3 - 2 * f); h = h * h * (3 - 2 * h);
    const at = (a: number, b: number) => g[(((b % n) + n) % n) * n + (((a % n) + n) % n)];
    return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - h) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * h;
  };
}

/**
 * One 8 m tile of cast concrete: seams on a 4 m grid, tie-bolts, pores, rain streaks.
 * Alpha carries the paint-chip mask used by the shader below.
 */
function concrete(size: number) {
  const N = [8, 16, 32, 64, 128].map((n, i) => tileNoise(n, 40 + i)), streak = tileNoise(48, 9);
  const H = new Float32Array(size * size), col = new Uint8Array(size * size * 4), nor = new Uint8Array(size * size * 4), rough = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, i = y * size + x;
    const big = N[0](u, v) * 0.5 + N[1](u, v) * 0.3 + N[2](u, v) * 0.2, fine = N[3](u, v) * 0.5 + N[4](u, v) * 0.5;
    const pu = Math.abs(((u * 2 + 0.5) % 1) - 0.5) / 2, pv = Math.abs(((v * 2 + 0.5) % 1) - 0.5) / 2; // distance to seam, tile units
    const seam = 1 - Math.min(1, Math.min(pu, pv) / 0.0042), near = Math.exp(-Math.min(pu, pv) * 42);
    const bx = Math.abs(((u * 4 + 0) % 1) - 0.5) / 4, by = Math.abs(((v * 4 + 0) % 1) - 0.5) / 4, bolt = Math.hypot(bx, by) < 0.0065 ? 1 : 0;
    const chipN = N[1](u + 0.3, v) * 0.45 + N[2](u, v + 0.2) * 0.35 + N[3](u, v) * 0.2 + near * 0.17;
    const chip = Math.min(1, Math.max(0, (chipN - 0.72) * 26));
    const run = Math.pow(streak(u, v * 0.06), 3) * 0.3;
    H[i] = big * 0.35 + fine * 0.22 - seam * 1.3 - bolt * 0.9 - chip * 0.25;
    const a = Math.min(1, 0.80 + big * 0.2 + (fine - 0.5) * 0.12 - run * 0.5 - near * 0.10) * (1 - seam * 0.55) * (1 - bolt * 0.45);
    col.set([a * 255, a * 253, a * 249, (1 - chip) * 255], i * 4);
    const r = 0.62 + big * 0.22 + chip * 0.2 + run * 0.2; rough.set([0, Math.min(1, r) * 255, 0, 255], i * 4);
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const g = (a: number, b: number) => H[((b + size) % size) * size + ((a + size) % size)];
    const dx = (g(x - 1, y) - g(x + 1, y)) * 1.5, dy = (g(x, y - 1) - g(x, y + 1)) * 1.5, l = Math.hypot(dx, dy, 1);
    nor.set([(dx / l * 0.5 + 0.5) * 255, (dy / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255, 255], (y * size + x) * 4);
  }
  const tex = (d: Uint8Array, srgb = false) => {
    const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
  };
  return { map: tex(col, true), normalMap: tex(nor), roughnessMap: tex(rough) };
}

function leafTexture() {
  const s = 128, d = new Uint8Array(s * s * 4), r = rng(3);
  const blobs = Array.from({ length: 26 }, () => { const a = r() * 6.28, q = Math.sqrt(r()) * 0.36; return { x: 0.5 + Math.cos(a) * q, y: 0.5 + Math.sin(a) * q, a: r() * 6.28, l: 0.09 + r() * 0.06, b: 0.75 + r() * 0.35 }; });
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    let al = 0, br = 0.8;
    for (const b of blobs) { const dx = x / s - b.x, dy = y / s - b.y, u = (dx * Math.cos(b.a) + dy * Math.sin(b.a)) / b.l, v = (-dx * Math.sin(b.a) + dy * Math.cos(b.a)) / (b.l * 0.42); if (u * u + v * v < 1) { al = 1; br = b.b * (1 - 0.18 * Math.abs(v)); } }
    d.set([br * 215, br * 225, br * 200, al * 255], (y * s + x) * 4);
  }
  const t = new THREE.DataTexture(d, s, s); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return t;
}

export function createMaterials(quality: number) {
  const tex = concrete(quality > 0 ? 1024 : 512), time = { value: 0 };
  const solid = new THREE.MeshStandardMaterial({ ...tex, vertexColors: true, metalness: 0.02, envMapIntensity: 0.7, normalScale: new THREE.Vector2(0.9, 0.9) });
  solid.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader
      .replace('#include <map_fragment>', 'vec4 tx = texture2D(map, vMapUv); vec4 wide = texture2D(map, vMapUv * .13 + .31); diffuseColor.rgb *= tx.rgb * mix(.80, 1.12, wide.g);')
      .replace('#include <color_fragment>', /* glsl */ `
        float hi = max(vColor.r, max(vColor.g, vColor.b)), lo = min(vColor.r, min(vColor.g, vColor.b));
        float painted = smoothstep(.55, .8, (hi - lo) / max(hi, .001));
        painted *= step(vColor.g, max(vColor.r, vColor.b * 1.02) * 1.35); // meadow is not paint
        float worn = (1. - tx.a) * painted;
        diffuseColor.rgb *= mix(vColor.rgb, vec3(.62, .53, .41), worn * .85);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor *= mix(1., .62, painted * (1. - worn));');
  };
  const glow = new THREE.ShaderMaterial({
    uniforms: { t: time, fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 } }, fog: true,
    vertexShader: '#include <fog_pars_vertex>\nattribute vec3 color; varying vec3 n, v; varying vec3 w; varying float amber; void main(){ amber = step(color.b * 2., color.r); vec4 wp = modelMatrix * vec4(position, 1.); w = wp.xyz; vec4 mvPosition = viewMatrix * wp; n = normalize(mat3(viewMatrix) * mat3(modelMatrix) * normal); v = normalize(-mvPosition.xyz); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}',
    fragmentShader: /* glsl */ `#include <fog_pars_fragment>
      varying vec3 n, v; varying vec3 w; varying float amber; uniform float t;
      void main(){ float f = max(dot(normalize(n), normalize(v)), 0.); float p = .82 + .18 * sin(t * 2.4 + w.x * .3 + w.z * .3);
        vec3 c = mix(mix(vec3(.05,.72,1.), vec3(1.,.36,.06), amber), mix(vec3(.75,1.,1.), vec3(1.,.86,.5), amber), f * f) * 1.9 * p; float l = length(w - cameraPosition);
        gl_FragColor = vec4(mix(c, applyFog(c), .55 * smoothstep(60., 400., l)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const leaf = new THREE.MeshLambertMaterial({ map: leafTexture(), vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide });
  leaf.onBeforeCompile = (s) => {
    s.uniforms.t = time;
    s.vertexShader = 'uniform float t;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += vec3(sin(t * 1.7 + position.x * .7 + position.y), sin(t * 2.3 + position.z) * .4, cos(t * 1.4 + position.z * .6)) * .07;');
    // Light leaves by the canopy's shape on both faces.
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);');
  };
  const water = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: time },
    vertexShader: 'varying vec2 u; varying float l; void main(){ u = uv; vec4 m = viewMatrix * vec4(position, 1.); l = length(m.xyz); gl_Position = projectionMatrix * m; }',
    fragmentShader: /* glsl */ `varying vec2 u; varying float l; uniform float t;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){ float y = sqrt(u.y); float a = n(vec2(u.x * 16., y * 9. - t * 2.6)) * .6 + n(vec2(u.x * 38., y * 20. - t * 4.6)) * .4;
        float e = smoothstep(0., .16, u.x) * smoothstep(1., .84, u.x);
        float k = smoothstep(.22, .75, a + .2) * e * smoothstep(1., .72, u.y);
        gl_FragColor = vec4(mix(vec3(.55,.80,.92), vec3(1.05), a), k * .92);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return { solid, glow, leaf, water, time };
}
export type Materials = ReturnType<typeof createMaterials>;
