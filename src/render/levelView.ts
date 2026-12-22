import * as THREE from 'three';
import { basis, type Kit, type Mesh as KitMesh } from '../world/kit';
import type { LevelSim } from '../world/types';
import { gustAt } from '../sim/player';
import type { Sockets } from '../sim/sockets';
import type { Materials } from './materials';
import { rng } from '../core/math';

const toGeo = (m: KitMesh) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(m.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(m.nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(m.col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(m.uv, 2));
  return g;
};

/** Static architecture merged per zone, plus the moving dressing: pennants, streams, gates, mist. */
export class LevelView {
  group = new THREE.Group();
  private gates: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; hit: number }[] = [];
  private geos: THREE.BufferGeometry[] = [];
  private movers: { g: THREE.Group; socket?: number; spin?: { c: THREE.Vector3; w: number; phase: number } }[] = [];
  private puff = { value: new Float32Array(32) };

  constructor(private sim: LevelSim, kit: Kit, private mats: Materials) {
    for (const [name, c] of kit.chunks) {
      const mv = kit.movers.get(name), into = mv ? new THREE.Group() : this.group;
      if (mv) { this.group.add(into); this.movers.push({ g: into, ...mv }); if (mv.spin) into.position.copy(mv.spin.c); }
      for (const l of ['solid', 'glow', 'leaf', 'water'] as const) {
        if (!c[l].pos.length) continue;
        const g = toGeo(c[l]); this.geos.push(g);
        const m = new THREE.Mesh(g, mats[l]);
        const far = name.startsWith('far');
        m.castShadow = !far && (l === 'solid' || l === 'leaf'); m.receiveShadow = !far && l === 'solid';
        if (l === 'water') m.renderOrder = 3;
        into.add(m);
      }
    }
    this.buildGates(); this.buildStreams(); this.buildPennants(kit); this.buildMist(kit);
    if (sim.finish) this.buildFinish();
  }

  private buildGates() {
    for (const g of this.sim.gates) {
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        uniforms: { t: this.mats.time, k: { value: 0 } },
        vertexShader: 'varying vec2 u; void main(){ u = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: /* glsl */ `varying vec2 u; uniform float t, k;
          void main(){ float r = length(u), a = atan(u.y, u.x);
            float rim = exp(-pow((r - mix(.90, 1., k)) * mix(26., 9., k), 2.));
            float arrows = smoothstep(.55, 1., sin(a * 3. + r * 9. - t * 3.)) * smoothstep(.45, .92, r) * step(r, .93) * .22;
            vec3 c = mix(vec3(.25,.85,1.), vec3(1.,.72,.35), min(k * 4., 1.));
            float al = (rim * (1. + 3. * k * (1. - k) * 4.) + arrows) * (1. - k) ;
            gl_FragColor = vec4(c * al * 1.3, al); }`,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
      mesh.scale.setScalar(g.radius); mesh.position.copy(g.pos); mesh.lookAt(g.pos.clone().add(g.dir)); mesh.renderOrder = 6;
      this.group.add(mesh); this.gates.push({ mesh, mat, hit: -1 });
    }
  }

  private buildStreams() {
    if (!this.sim.winds.length) return;
    const per = 46, base = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(), r = rng(8);
    g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
    const o: number[] = [], d: number[] = [], s: number[] = [];
    this.sim.winds.forEach((w, wi) => {
      const ax = w.b.clone().sub(w.a), len = ax.length(), [x, y] = basis(ax.normalize());
      for (let i = 0; i < per; i++) {
        const a = r() * 6.28, q = Math.sqrt(r()) * w.radius, p = w.a.clone().addScaledVector(x, Math.cos(a) * q).addScaledVector(y, Math.sin(a) * q);
        o.push(p.x, p.y, p.z); d.push(ax.x * len, ax.y * len, ax.z * len); s.push(r(), w.speed / len, w.gust && wi < 32 ? wi : -1);
      }
    });
    g.setAttribute('o', new THREE.InstancedBufferAttribute(new Float32Array(o), 3)); g.setAttribute('d', new THREE.InstancedBufferAttribute(new Float32Array(d), 3)); g.setAttribute('s', new THREE.InstancedBufferAttribute(new Float32Array(s), 3));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { t: this.mats.time, puff: this.puff },
      vertexShader: /* glsl */ `attribute vec3 o, d, s; uniform float t, puff[32]; varying float a; varying vec2 u;
        void main(){ u = uv; float k = fract(s.x * 13.7 + t * s.y * (.7 + s.x * .5)); vec3 n = normalize(d), p = o + d * k;
          vec3 side = normalize(cross(n, cameraPosition - p)); p += side * position.x * .13 + n * position.y * (3.5 + 4. * s.x);
          a = sin(k * 3.1416) * (s.z < 0. ? 1. : .04 + 1.5 * puff[int(s.z + .5)]); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: 'varying float a; varying vec2 u; void main(){ float k = a * smoothstep(0.,.5,u.y) * smoothstep(1.,.8,u.y) * (1. - abs(u.x * 2. - 1.)); gl_FragColor = vec4(vec3(.75,.95,1.) * k * .75, k); }',
    }));
    m.frustumCulled = false; m.renderOrder = 6; this.group.add(m);
  }

  private buildPennants(kit: Kit) {
    const pos: number[] = [], col: number[] = [], ph: number[] = [], cs = ['#e2472b', '#f4ead4', '#187f8f'].map((c) => new THREE.Color(c));
    kit.pennants.forEach((p) => {
      const sag = p.sag, dir = p.b.clone().sub(p.a).setY(0).normalize();
      for (let i = 1; i <= p.n; i++) {
        const t = i / (p.n + 1), q = p.a.clone().lerp(p.b, t); q.y -= sag * 4 * t * (1 - t);
        const c = cs[i % 3], w = 0.55, h = 1.7;
        const pts = [q.clone().addScaledVector(dir, -w), q.clone().addScaledVector(dir, w), q.clone().add(new THREE.Vector3(0, -h, 0))];
        pts.forEach((v, j) => { pos.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); ph.push(j === 2 ? 1 : 0); });
      }
    });
    if (!pos.length) return;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('ph', new THREE.Float32BufferAttribute(ph, 1)); g.computeVertexNormals();
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => { s.uniforms.t = this.mats.time; s.vertexShader = 'uniform float t; attribute float ph;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += vec3(sin(t * 3. + position.x) * .25, .2, .75 + .35 * sin(t * 4.3 + position.x * 1.3)) * ph;'); };
    this.group.add(new THREE.Mesh(g, m));
  }

  private buildMist(kit: Kit) {
    const tex = softDot();
    for (const f of kit.mists) for (let i = 0; i < 3; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.55, depthWrite: false, fog: true }));
      s.position.copy(f.p).add(new THREE.Vector3((i - 1) * f.r * 0.6, i * 1.5, 0)); s.scale.setScalar(f.r * 3); s.renderOrder = 4; this.group.add(s);
    }
  }

  private buildFinish() {
    const cp = this.sim.checkpoints[this.sim.checkpoints.length - 1];
    const m = new THREE.Mesh(new THREE.PlaneGeometry(30, 34), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: this.mats.time },
      vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */ `varying vec2 u; uniform float t; float h(float x){ return fract(sin(x * 91.7) * 4375.5); }
        void main(){ vec2 p = (u - .5) * vec2(30., 34.); float r = length(p - vec2(0., 1.)); float col = floor(u.x * 56.), f = fract(u.x * 56.) - .5;
          float k = exp(-f * f * 40.) * (.35 + .65 * smoothstep(.3, 1., fract(u.y * (.6 + h(col)) + t * (.25 + h(col + 3.) * .4))));
          float a = k * smoothstep(15., 13., r) * (.28 + .5 * smoothstep(.9, 0., u.y)); gl_FragColor = vec4(mix(vec3(.35,.9,1.), vec3(1.,.8,.5), u.y) * a, a); }`,
    }));
    m.position.copy(cp.pos).setY(cp.pos.y + 2); m.renderOrder = 6; this.group.add(m);
  }

  resetGates() { this.gates.forEach((_, i) => this.rearmGate(i)); }
  rearmGate(i: number) { const g = this.gates[i]; g.hit = -1; g.mat.uniforms.k.value = 0; g.mesh.visible = true; g.mesh.scale.setScalar(this.sim.gates[i].radius); }
  hitGate(i: number, now: number) { this.gates[i].hit = now; }
  update(now: number, sockets?: Sockets) {
    if (sockets) {
      this.sim.winds.forEach((w, i) => { if (w.gust && i < 32) this.puff.value[i] = gustAt(w.gust, sockets.time); });
      for (const m of this.movers) {
        if (m.spin) { m.g.rotation.y = -m.spin.w * sockets.time - m.spin.phase; continue; }
        const s = sockets.list[m.socket!]; m.g.position.copy(s.a); if (s.orbit) m.g.rotation.y = -Math.atan2(s.a.z - s.orbit.c.z, s.a.x - s.orbit.c.x);
        if (s.brittle) { const worn = 1 - s.fuse / s.brittle; m.g.visible = s.gone <= 0 || (s.gone < 0.6 && Math.sin(s.gone * 50) > 0); m.g.position.x += Math.sin(now * 70) * 0.09 * worn; m.g.scale.setScalar(1 + 0.1 * worn * Math.sin(now * 40)); }
      }
    }
    this.mats.time.value = now;
    this.gates.forEach((g, i) => {
      if (g.hit < 0) return;
      const k = Math.min(1, (now - g.hit) / 0.7); g.mat.uniforms.k.value = k; g.mesh.scale.setScalar(this.sim.gates[i].radius * (1 + k * 0.9)); g.mesh.visible = k < 1;
    });
  }
  dispose() { this.geos.forEach((g) => g.dispose()); }
}

let dot: THREE.DataTexture | null = null;
export function softDot() {
  if (dot) return dot;
  const s = 64, d = new Uint8Array(s * s * 4);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const r = Math.hypot(x / (s - 1) - 0.5, y / (s - 1) - 0.5) * 2, a = Math.pow(Math.max(0, 1 - r), 1.7); d.set([255, 255, 255, a * 255], (y * s + x) * 4); }
  dot = new THREE.DataTexture(d, s, s); dot.magFilter = dot.minFilter = THREE.LinearFilter; dot.needsUpdate = true;
  return dot;
}
