import * as THREE from 'three';
import { clamp } from '../core/math';

const MAX = 260;
/** Draws the simulated node list as a glowing camera-facing ribbon. */
export class TetherView {
  mesh: THREE.Mesh;
  private pos: THREE.BufferAttribute; private side: THREE.BufferAttribute; private dir: THREE.BufferAttribute; private u: Record<string, THREE.IUniform>;
  /** 0..1 while the line is still flying out to the anchor. */
  private shot = 1; private snap = 0; private last: THREE.Vector3[] = [];
  constructor(scene: THREE.Object3D, ghost = false) {
    const g = new THREE.BufferGeometry(), idx: number[] = [], side = new Float32Array(MAX * 4);
    for (let i = 0; i < MAX; i++) { side.set([-1, 0, 1, 0], i * 4); if (i < MAX - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    this.pos = new THREE.BufferAttribute(new Float32Array(MAX * 6), 3); this.dir = new THREE.BufferAttribute(new Float32Array(MAX * 6), 3); this.side = new THREE.BufferAttribute(side, 2);
    g.setAttribute('position', this.pos); g.setAttribute('dir', this.dir); g.setAttribute('side', this.side); g.setIndex(idx);
    this.u = { tension: { value: 0 }, alpha: { value: 1 }, warm: { value: ghost ? 1 : 0 }, t: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `attribute vec3 dir; attribute vec2 side; varying vec2 s; varying float along; uniform float tension;
        void main(){ s = side; along = side.y; vec3 view = cameraPosition - position; float l = length(view);
          vec3 w = normalize(cross(dir, view)); float r = max(.17, l * .0042); gl_Position = projectionMatrix * viewMatrix * vec4(position + w * side.x * r, 1.); }`,
      fragmentShader: /* glsl */ `varying vec2 s; varying float along; uniform float tension, alpha, warm, t;
        void main(){ float x = abs(s.x), core = smoothstep(.34, .14, x), halo = pow(max(0., 1. - x), 2.4);
          vec3 cool = mix(vec3(.05,.65,1.), vec3(.35,.95,1.), tension), c = mix(cool, vec3(1.,.62,.28), warm);
          float pulse = .8 + .2 * sin(along * 1.6 - t * 26.);
          vec3 col = c * halo * (.55 + .9 * tension) * pulse + mix(c, vec3(1.), .72) * core * (1.35 + tension);
          gl_FragColor = vec4(col, core * .9 + halo * .12) * alpha; }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; this.mesh.visible = false; scene.add(this.mesh);
  }

  fire() { this.shot = 0; this.snap = 0; }

  update(nodes: THREE.Vector3[] | null, hand: THREE.Vector3, slack: number, tension: number, dt: number, t: number) {
    this.u.t.value = t;
    if (nodes && nodes.length) {
      this.snap = 1; this.shot = Math.min(1, this.shot + dt / 0.075);
      const pts: THREE.Vector3[] = nodes.map((n) => n.clone()), end = nodes[nodes.length - 1], n = 22, len = end.distanceTo(hand);
      const sag = Math.min(Math.sqrt(Math.max(0, slack) * len * 0.35), len * 0.1), buzz = tension * 0.035;
      for (let i = 1; i <= n; i++) {
        const k = i / n, q = end.clone().lerp(hand, k); q.y -= sag * 4 * k * (1 - k);
        const env = Math.sin(k * Math.PI); q.x += Math.sin(t * 95 + k * 9) * buzz * env; q.y += Math.cos(t * 83 + k * 7) * buzz * env;
        pts.push(q);
      }
      if (this.shot < 1 && nodes.length === 1) for (const q of pts) { const d = q.distanceTo(hand) / Math.max(len, 0.1), w = this.shot; q.copy(hand).lerp(end, Math.min(d, w)); q.x += Math.sin(d * 22) * (1 - w) * 0.7 * Math.min(d, w); q.y += Math.cos(d * 22) * (1 - w) * 0.7 * Math.min(d, w); }
      this.last = pts; this.u.tension.value = tension; this.u.alpha.value = 1; this.write(pts);
    } else if (this.snap > 0 && this.last.length) {
      // Released: the free end whips back toward the anchor and fades.
      this.snap = Math.max(0, this.snap - dt * 4.5);
      const e = 1 - this.snap, a = this.last[0], m = this.last.length;
      this.write(this.last.map((q, i) => { const k = i / m, p = q.clone().lerp(a, clamp(e * 1.3 * k)); p.x += Math.sin(k * 26 + t * 40) * e * k * 0.9; p.y += Math.cos(k * 21 + t * 36) * e * k * 0.9; return p; }));
      this.u.alpha.value = this.snap * this.snap;
    } else this.mesh.visible = false;
  }

  private write(pts: THREE.Vector3[]) {
    const n = Math.min(pts.length, MAX), d = new THREE.Vector3(); let along = 0; this.mesh.visible = true;
    for (let i = 0; i < n; i++) {
      const p = pts[i]; d.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]); if (d.lengthSq() < 1e-8) d.set(0, 1, 0); d.normalize(); if (i) along += p.distanceTo(pts[i - 1]);
      for (let k = 0; k < 2; k++) { this.pos.setXYZ(i * 2 + k, p.x, p.y, p.z); this.dir.setXYZ(i * 2 + k, d.x, d.y, d.z); this.side.setY(i * 2 + k, along); }
    }
    this.pos.needsUpdate = this.dir.needsUpdate = this.side.needsUpdate = true; this.mesh.geometry.setDrawRange(0, (n - 1) * 6);
  }
  hide() { this.snap = 0; this.last = []; this.mesh.visible = false; }
}
