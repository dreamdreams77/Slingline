import * as THREE from 'three';
import { clamp } from '../core/math';

const N = 360;
interface P { p: THREE.Vector3; v: THREE.Vector3; life: number; max: number; size: number; drag: number; g: number; stretch: number; c: THREE.Color; a: number }

/** Pooled streak particles plus wind lines that wrap around the camera. */
export class Fx {
  private pool: P[] = []; private mesh: THREE.Mesh; private at: Record<string, THREE.InstancedBufferAttribute> = {}; private i = 0;
  private lines: THREE.Mesh; private lu: Record<string, THREE.IUniform>;
  constructor(scene: THREE.Object3D) {
    for (let i = 0; i < N; i++) this.pool.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1, size: 0.1, drag: 1, g: 0, stretch: 0, c: new THREE.Color(), a: 1 });
    const base = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position);
    for (const [k, s] of [['o', 4], ['d', 3], ['c', 4]] as const) { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); this.at[k] = a; }
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `attribute vec4 o, c; attribute vec3 d; varying vec2 u; varying vec4 k;
        void main(){ u = position.xy; k = c; vec4 m = viewMatrix * vec4(o.xyz, 1.); vec3 e = mat3(viewMatrix) * d; float l = length(e.xy); vec2 ax = l > 1e-4 ? e.xy / l : vec2(0., 1.);
          m.xy += vec2(-ax.y, ax.x) * position.x * o.w + ax * position.y * (o.w + l); gl_Position = projectionMatrix * m; }`,
      fragmentShader: 'varying vec2 u; varying vec4 k; void main(){ float a = pow(max(0., 1. - length(u)), 1.4); gl_FragColor = vec4(k.rgb * a, a * k.a); }',
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 9; scene.add(this.mesh);

    const M = 90, lg = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1), r = new Float32Array(M * 3); for (let i = 0; i < r.length; i++) r[i] = Math.random();
    lg.index = q.index; lg.setAttribute('position', q.attributes.position); lg.setAttribute('r', new THREE.InstancedBufferAttribute(r, 3));
    this.lu = { off: { value: new THREE.Vector3() }, vel: { value: new THREE.Vector3() }, k: { value: 0 } };
    this.lines = new THREE.Mesh(lg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.lu, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `attribute vec3 r; uniform vec3 vel; uniform float k; varying float a; varying vec2 u;
        void main(){ u = position.xy; vec3 B = vec3(34.), p = r * B; p = mod(p - cameraPosition, B) - B * .5 + cameraPosition; vec3 rel = p - cameraPosition, d = normalize(vel + 1e-4);
          vec3 s = normalize(cross(d, rel)); float dist = length(rel), off = length(rel - d * dot(rel, d));
          p += s * position.x * .035 + d * position.y * (1.5 + length(vel) * .09); a = k * smoothstep(17., 10., dist) * smoothstep(2.5, 6., off) * (.4 + .6 * r.x); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: 'varying float a; varying vec2 u; void main(){ float k = a * (1. - abs(u.x) * 2.) * smoothstep(.5, .0, abs(u.y)); gl_FragColor = vec4(vec3(.85,.96,1.) * k, k); }',
    }));
    this.lines.frustumCulled = false; this.lines.renderOrder = 9; scene.add(this.lines);
  }

  private spawn(p: THREE.Vector3, v: THREE.Vector3, o: Partial<P>) { const q = this.pool[this.i = (this.i + 1) % N]; q.p.copy(p); q.v.copy(v); Object.assign(q, { size: 0.1, drag: 2, g: 0, stretch: 0.02, a: 0.2, max: 0.6 }, o); q.life = q.max; }
  private rnd(s: number) { return new THREE.Vector3((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s); }

  burst(p: THREE.Vector3, vel: THREE.Vector3, power: number) {
    for (let i = 0; i < 10 + power * 26; i++) this.spawn(p, vel.clone().multiplyScalar(0.25 + Math.random() * 0.35).add(this.rnd(9 + power * 14)), { c: new THREE.Color().setRGB(0.5, 1.5, 2.1).lerp(new THREE.Color(2.2, 1.3, 0.6), Math.random() * power), size: 0.05 + Math.random() * 0.05, stretch: 0.045, max: 0.35 + Math.random() * 0.45, a: 0 });
  }
  attach(p: THREE.Vector3) { for (let i = 0; i < 16; i++) this.spawn(p, this.rnd(17), { c: new THREE.Color(0.6, 1.8, 2.3), size: 0.07, stretch: 0.05, max: 0.28, a: 0 }); }
  dust(p: THREE.Vector3, vel: THREE.Vector3, n: number) { const c = new THREE.Color('#e9dcc4'); for (let i = 0; i < n; i++) this.spawn(p.clone().add(this.rnd(0.5)).setY(p.y - 0.85), vel.clone().multiplyScalar(0.28).add(this.rnd(4)).setY(0.6 + Math.random() * 1.6), { c: c.clone().multiplyScalar(0.42), a: 0.42, size: 0.22 + Math.random() * 0.3, stretch: 0, drag: 3.2, max: 0.5 + Math.random() * 0.4 }); }
  gate(p: THREE.Vector3, r: number, x: THREE.Vector3, y: THREE.Vector3) { for (let i = 0; i < 44; i++) { const a = (i / 44) * 6.283, o = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)); this.spawn(p.clone().addScaledVector(o, r * 0.9), o.multiplyScalar(7 + Math.random() * 6), { c: new THREE.Color(2.2, 1.35, 0.6), size: 0.09, stretch: 0.05, max: 0.5 + Math.random() * 0.3, a: 0 }); } }
  trail(p: THREE.Vector3, vel: THREE.Vector3, flow: number) { this.spawn(p.clone().add(this.rnd(0.5)), vel.clone().multiplyScalar(0.12), { c: new THREE.Color().setRGB(0.3, 0.9, 1.2).lerp(new THREE.Color(1.6, 0.75, 0.3), flow).multiplyScalar(0.7), size: 0.045, stretch: 0.12, drag: 0.4, max: 0.6, a: 0 }); }

  update(dt: number, vel: THREE.Vector3, wind: number) {
    const { o, d, c } = this.at;
    this.pool.forEach((q, i) => {
      if (q.life > 0) { q.life -= dt; q.v.multiplyScalar(Math.exp(-q.drag * dt)); q.v.y -= q.g * dt; q.p.addScaledVector(q.v, dt); }
      const k = Math.max(0, q.life / q.max), grow = q.stretch ? 1 : 1 + (1 - k) * 1.6;
      o.setXYZW(i, q.p.x, q.p.y, q.p.z, k > 0 ? q.size * grow : 0); d.setXYZ(i, q.v.x * q.stretch, q.v.y * q.stretch, q.v.z * q.stretch); c.setXYZW(i, q.c.r * k, q.c.g * k, q.c.b * k, q.a * k);
    });
    o.needsUpdate = d.needsUpdate = c.needsUpdate = true;
    this.lu.vel.value.copy(vel); this.lu.k.value = clamp((vel.length() - 17) / 34) * 0.55 * wind; this.lines.visible = this.lu.k.value > 0.01;
  }
  clear() { this.pool.forEach((q) => (q.life = 0)); }
}
