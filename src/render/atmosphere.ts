import * as THREE from 'three';

export const SUN = new THREE.Vector3(-0.66, 0.5, 0.36).normalize();
export const CLOUD_Y = -58;
const vec = (v: THREE.Vector3) => `vec3(${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})`;

export const NOISE = /* glsl */ `
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * vn(p); p = mat2(1.6,1.2,-1.2,1.6) * p; a *= .5; } return s; }
`;

/** Sky colour toward a direction: shared by the dome, the fog and the cloud sea so horizons never show a seam. */
const HAZE = /* glsl */ `
vec3 hazeTint(vec3 d, float storm){
  float s = max(dot(normalize(d), ${vec(SUN)}), 0.);
  vec3 fair = mix(vec3(.36,.66,.86), vec3(1.,.80,.56), .75 * pow(s, 3.)) + vec3(.35,.22,.08) * pow(s, 24.);
  vec3 foul = mix(vec3(.20,.36,.44), vec3(1.05,.56,.30), .85 * pow(s, 2.6)) + vec3(.5,.24,.06) * pow(s, 20.);
  return mix(fair, foul, storm);
}`;

/** Replaces three's fog with distance haze plus a dense bank that swallows everything near the cloud sea. */
export function installFog() {
  const S = THREE.ShaderChunk as unknown as Record<string, string>;
  if (S.__slingline) return;
  S.__slingline = '1';
  S.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogW;\n#endif';
  S.fog_vertex = '#ifdef USE_FOG\n vFogW = cameraPosition + transpose(mat3(viewMatrix)) * mvPosition.xyz;\n#endif';
  S.fog_pars_fragment = `#ifdef USE_FOG
   varying vec3 vFogW; uniform vec3 fogColor; uniform float fogDensity;
   ${HAZE}
   // Storms are thicker air, so the density itself says how stormy the day is.
   vec3 applyFog(vec3 c){
     float storm = clamp((fogDensity - .00135) / .0004, 0., 1.);
     vec3 d = vFogW - cameraPosition; float l = length(d);
     float f = 1. - exp(-pow(l * fogDensity, 1.35));
     c = mix(c, hazeTint(d, storm), f * .96);
     float wob = 4. * sin(vFogW.x * .045) * cos(vFogW.z * .04);
     float b = smoothstep(-24., ${(CLOUD_Y + 6).toFixed(1)}, vFogW.y + wob);
     return mix(c, mix(vec3(.93,.95,.96), vec3(.34,.44,.50), storm), b * b);
   }
  #endif`;
  // Applied in linear light, before tone mapping, on every path.
  S.opaque_fragment += '\n#ifdef USE_FOG\n gl_FragColor.rgb = applyFog(gl_FragColor.rgb);\n#endif\n';
  S.fog_fragment = '';
}

export class Sky {
  group = new THREE.Group();
  time = { value: 0 }; storm = { value: 0 };
  private dome: THREE.Mesh; private sea: THREE.Mesh;

  constructor(quality: number) {
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { t: this.time, storm: this.storm },
      vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
      fragmentShader: /* glsl */ `varying vec3 d; uniform float t, storm; ${NOISE} ${HAZE}
      void main(){
        vec3 n = normalize(d); float y = max(n.y, 0.);
        vec3 zen = mix(vec3(.02,.17,.50), vec3(.015,.055,.10), storm), mid = mix(vec3(.05,.42,.74), vec3(.05,.19,.27), storm);
        vec3 c = mix(mid, zen, smoothstep(.12, .75, y));
        c = mix(hazeTint(n, storm), c, smoothstep(-.02, .30, n.y));
        float s = max(dot(n, ${vec(SUN)}), 0.);
        c += vec3(1.,.82,.55) * (pow(s, 1400.) * 14. + pow(s, 90.) * .35 + pow(s, 12.) * .16);
        // Two decks of painted cloud, stretched toward the horizon.
        vec2 q = n.xz / (n.y + .16);
        float m = smoothstep(.02, .16, n.y);
        float a = fbm(q * 1.15 + vec2(t * .004, 0.)), b = fbm(q * 1.15 + ${vec(SUN)}.xz * .16 + vec2(t * .004, 0.));
        float dens = smoothstep(.50 - .16 * storm, .74 - .06 * storm, a) * m;
        vec3 lit = mix(vec3(.62,.72,.84), vec3(1.12,1.05,.96), clamp(.55 + (a - b) * 4.5, 0., 1.)) + s * s * vec3(.18,.10,.02);
        lit = mix(lit, mix(vec3(.05,.10,.14), vec3(.30,.38,.42), clamp(.5 + (a - b) * 5., 0., 1.)) + pow(s, 4.) * vec3(.75,.32,.12), storm);
        c = mix(c, lit, dens * .92);
        float w = smoothstep(.5, .9, fbm(vec2(q.x * .45, q.y * 2.6) + 7.)) * smoothstep(.10, .4, n.y);
        c = mix(c, vec3(.95,.97,1.), w * .33 * (1. - storm * .85));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), domeMat);
    this.dome.frustumCulled = false; this.dome.renderOrder = -10;
    this.group.add(this.dome);

    // Cloud sea: a displaced sheet lit by its own slope.
    const n = quality > 0 ? 190 : 110, g = new THREE.PlaneGeometry(2600, 2600, n, n); g.rotateX(-Math.PI / 2);
    this.sea = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { t: this.time, storm: this.storm },
      vertexShader: /* glsl */ `varying vec3 w; varying float hgt; uniform float t; ${NOISE}
      void main(){ vec3 p = (modelMatrix * vec4(position, 1.)).xyz; vec2 q = p.xz * .0135 + vec2(t * .012, t * .004);
        hgt = fbm(q); p.y += (hgt - .5) * 44.; w = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: /* glsl */ `varying vec3 w; varying float hgt; uniform float t, storm; ${NOISE} ${HAZE}
      void main(){
        vec2 q = w.xz * .0135 + vec2(t * .012, t * .004);
        float e = .10, h0 = fbm(q) + .35 * fbm(q * 4.1 + t * .01);
        float hx = fbm(q + vec2(e, 0.)) + .35 * fbm((q + vec2(e, 0.)) * 4.1 + t * .01), hz = fbm(q + vec2(0., e)) + .35 * fbm((q + vec2(0., e)) * 4.1 + t * .01);
        vec3 n = normalize(vec3(h0 - hx, e * 1.5, h0 - hz));
        float l = clamp(dot(n, ${vec(SUN)}) * .85 + .25, 0., 1.);
        vec3 c = mix(mix(vec3(.50,.66,.82), vec3(1.10,1.02,.93), l), mix(vec3(.10,.19,.25), vec3(.72,.56,.46), l), storm); c *= .82 + .3 * smoothstep(.25, .75, hgt);
        vec3 d = w - cameraPosition; float f = 1. - exp(-pow(length(d) * .0021, 1.6));
        gl_FragColor = vec4(mix(c, hazeTint(d, storm), f), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }));
    this.sea.position.y = CLOUD_Y; this.sea.frustumCulled = false;
    this.group.add(this.sea, this.puffs(quality > 0 ? 130 : 60), this.mountains());
  }

  /** Soft billows that drift at the height of the lowest swings, giving parallax. */
  private puffs(count: number) {
    const base = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
    g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
    const o = new Float32Array(count * 4), r = mulberry(5);
    for (let i = 0; i < count; i++) {
      const x = (r() - 0.5) * 520, near = Math.abs(x) < 45;
      o.set([x, CLOUD_Y + 4 + r() * (near ? 10 : 34), 60 - r() * 900, 34 + r() * 60], i * 4);
    }
    g.setAttribute('o', new THREE.InstancedBufferAttribute(o, 4));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { t: this.time, storm: this.storm },
      vertexShader: /* glsl */ `attribute vec4 o; varying vec2 u; varying float s, dist; varying vec3 dir; uniform float t;
      void main(){ u = uv; s = fract(o.w * 7.13); vec3 c = o.xyz; c.x += sin(t * .02 + o.w) * 14.; dir = c - cameraPosition; dist = length(dir);
        vec4 mv = viewMatrix * vec4(c, 1.); mv.xy += position.xy * o.w * vec2(1.5, .8); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `varying vec2 u; varying float s, dist; varying vec3 dir; uniform float t, storm; ${NOISE} ${HAZE}
      void main(){ vec2 p = u - .5; float n = fbm(u * 3.2 + s * 40. + t * .012);
        float a = smoothstep(.5, .12, length(p * vec2(1., 1.25)) + (n - .5) * .55);
        float l = clamp(.45 + p.y * 1.1 + (n - .5) * 1.1, 0., 1.);
        vec3 c = mix(mix(vec3(.60,.73,.86), vec3(1.08,1.02,.95), l), mix(vec3(.16,.25,.31), vec3(.62,.55,.50), l), storm);
        c = mix(c, hazeTint(dir, storm), 1. - exp(-dist * .0016));
        gl_FragColor = vec4(c, a * .62 * smoothstep(12., 70., dist));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5;
    return mesh;
  }

  private mountains() {
    const grp = new THREE.Group(), mat = new THREE.MeshLambertMaterial({ color: '#7f93a3', flatShading: true });
    for (let ring = 0; ring < 2; ring++) {
      const seg = 220, rows = 7, R = 820 + ring * 330, pos: number[] = [], idx: number[] = [];
      const ridge = (a: number) => { let h = 0; for (let k = 1; k < 7; k++) h += Math.abs(Math.sin(a * (3 + k * 2.7) + k * 1.7 + ring * 3)) / k; return Math.pow(h / 2.2, 2.1) * (150 + ring * 90); };
      for (let i = 0; i <= seg; i++) for (let j = 0; j <= rows; j++) {
        const a = (i / seg) * Math.PI * 2, t = j / rows, h = ridge(a) * t, jag = Math.sin(i * 12.9 + j * 78.2) * 13 * t * (1 - t) * 3;
        const r = R + t * 110 + jag;
        pos.push(Math.cos(a) * r, CLOUD_Y - 12 + h + jag * 0.5, Math.sin(a) * r - 340);
      }
      for (let i = 0; i < seg; i++) for (let j = 0; j < rows; j++) { const a = i * (rows + 1) + j, b = a + rows + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat); (mat as THREE.Material).side = THREE.DoubleSide; m.frustumCulled = false; grp.add(m);
    }
    return grp;
  }

  update(t: number, cam: THREE.Vector3) { this.time.value = t; this.sea.position.x = Math.round(cam.x / 14) * 14; this.sea.position.z = Math.round(cam.z / 14) * 14; }
}

const mulberry = (a: number) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
