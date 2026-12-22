import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/math';
import { BONES, BONE_NAMES, bodyGeometry, type BoneName } from './body';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const REST: Partial<Record<BoneName, THREE.Vector3>> = {
  armR: V(0.195, -0.195, 0).normalize(), foreR: V(0.175, -0.175, 0).normalize(), armL: V(-0.195, -0.195, 0).normalize(), foreL: V(-0.175, -0.175, 0).normalize(),
  legR: V(0.01, -0.41, -0.01).normalize(), shinR: V(0.005, -0.41, 0.02).normalize(), legL: V(-0.01, -0.41, -0.01).normalize(), shinL: V(-0.005, -0.41, 0.02).normalize(),
};

type D3 = [number, number, number];
/** Limb directions in body space (x right, y up, -z forward); the solver turns them into joint rotations. */
interface Pose { spine: D3; head: D3; armR: D3; foreR: D3; armL: D3; foreL: D3; legR: D3; shinR: D3; legL: D3; shinL: D3; toe: number }

const POSES = {
  idle: { spine: [0.03, 0, 0], head: [0, 0, 0], armR: [0.32, -1, 0.02], foreR: [0.16, -1, -0.3], armL: [-0.32, -1, 0.02], foreL: [-0.16, -1, -0.3], legR: [0.14, -1, -0.04], shinR: [0.05, -1, 0.05], legL: [-0.14, -1, 0.03], shinL: [-0.05, -1, 0.08], toe: 0 },
  rise: { spine: [-0.1, 0.1, 0], head: [-0.1, 0, 0], armR: [0.55, 0.75, -0.5], foreR: [0.2, 1, -0.4], armL: [-0.9, -0.3, 0.2], foreL: [-0.8, -0.1, -0.4], legR: [0.12, -0.6, -0.85], shinR: [0, -1, 0.35], legL: [-0.1, -1, 0.35], shinL: [0, -0.75, 0.75], toe: 0.5 },
  fall: { spine: [-0.2, 0, 0], head: [0.2, 0, 0], armR: [1, 0.35, 0.1], foreR: [0.9, 0.6, -0.2], armL: [-1, 0.35, 0.1], foreL: [-0.9, 0.6, -0.2], legR: [0.28, -0.85, -0.5], shinR: [0.1, -0.8, 0.55], legL: [-0.28, -1, 0.1], shinL: [-0.1, -0.7, 0.7], toe: 0.4 },
  fly: { spine: [-0.22, 0, 0], head: [-0.55, 0, 0], armR: [1, 0.12, 0.42], foreR: [1, 0.05, 0.25], armL: [-1, 0.12, 0.42], foreL: [-1, 0.05, 0.25], legR: [0.16, -1, 0.1], shinR: [0.05, -1, 0.35], legL: [-0.14, -1, 0.32], shinL: [-0.05, -0.8, 0.75], toe: 0.9 },
  dive: { spine: [-0.05, 0, 0], head: [-0.35, 0, 0], armR: [0.36, -0.95, 0.35], foreR: [0.16, -1, 0.3], armL: [-0.36, -0.95, 0.35], foreL: [-0.16, -1, 0.3], legR: [0.05, -1, 0.06], shinR: [0, -1, 0.16], legL: [-0.05, -1, 0.02], shinL: [0, -1, 0.1], toe: 1.1 },
  brake: { spine: [0.35, 0, 0], head: [0.25, 0, 0], armR: [0.95, 0.25, -0.5], foreR: [0.7, 0.75, -0.45], armL: [-0.95, 0.25, -0.5], foreL: [-0.7, 0.75, -0.45], legR: [0.38, -0.55, -0.8], shinR: [0.2, -1, -0.25], legL: [-0.38, -0.55, -0.8], shinL: [-0.2, -1, -0.25], toe: -0.4 },
  hang: { spine: [-0.12, 0.18, 0.05], head: [-0.15, 0, 0], armR: [0.08, 1, -0.05], foreR: [-0.02, 1, -0.02], armL: [-0.85, -0.25, 0.5], foreL: [-0.9, -0.1, 0.1], legR: [0.12, -1, 0.2], shinR: [0.02, -0.75, 0.75], legL: [-0.1, -1, -0.12], shinL: [0, -1, 0.4], toe: 0.8 },
  tuck: { spine: [0.35, 0.15, 0], head: [-0.2, 0, 0], armR: [0.06, 1, -0.1], foreR: [-0.02, 1, -0.05], armL: [-0.3, 0.75, -0.7], foreL: [0.35, 1, -0.15], legR: [0.14, -0.15, -1], shinR: [0.02, -1, 0.35], legL: [-0.14, -0.35, -1], shinL: [0, -1, 0.5], toe: 0.6 },
  crouch: { spine: [0.75, 0, 0], head: [-0.55, 0, 0], armR: [0.7, -0.7, 0.35], foreR: [0.4, -0.9, -0.3], armL: [-0.6, -0.8, -0.4], foreL: [-0.2, -1, -0.5], legR: [0.22, -0.35, -0.95], shinR: [0.02, -0.8, 0.65], legL: [-0.25, -0.6, -0.6], shinL: [-0.05, -0.55, 0.9], toe: 0 },
} satisfies Record<string, Pose>;
type PoseName = keyof typeof POSES;

export interface AthleteState {
  pos: THREE.Vector3; vel: THREE.Vector3; facing: number;
  grounded: boolean; diving: boolean; braking: boolean; reel: number;
  /** Direction from the body to where the line leaves, when attached. */
  line: THREE.Vector3 | null; tension: number;
  /** Heels dug in, drawing the line. */
  planted?: boolean;
  /** Normal of the wall underfoot. */
  wall?: THREE.Vector3 | null;
}

function run(phase: number, speed: number): Pose {
  const s = Math.sin(phase), c = Math.cos(phase), k = clamp(speed / 11.5, 0.25, 1.1);
  const thigh = (q: number): D3 => [0.05, -Math.cos(q * 0.95 * k + 0.15), -Math.sin(q * 0.95 * k + 0.15)];
  const shin = (q: number, d: number): D3 => { const a = q * 0.95 * k + 0.15 - (0.35 + 1.35 * k * Math.max(0, d) + 0.1); return [0, -Math.cos(a), -Math.sin(a)]; };
  const arm = (q: number, m: number): D3 => [0.28 * m, -Math.cos(q * k), -Math.sin(q * k)];
  const fore = (q: number, m: number): D3 => { const a = q * k + 1.45; return [0.05 * m, -Math.cos(a), -Math.sin(a)]; };
  return { spine: [0.2 * k, s * 0.22, 0], head: [-0.16 * k, -s * 0.12, 0], armR: arm(-s, 1), foreR: fore(-s, 1), armL: arm(s, -1), foreL: fore(s, -1), legR: thigh(s), shinR: shin(s, -c), legL: thigh(-s), shinL: shin(-s, c), toe: 0.1 };
}

/** Procedurally posed athlete. The same class draws the ghost. */
export class Athlete {
  group = new THREE.Group();
  /** World position of the line hand, for the tether to meet. */
  hand = new THREE.Vector3();
  private bones: Record<BoneName, THREE.Bone>;
  private root = new THREE.Group();
  private q: Record<string, THREE.Quaternion> = {};
  private bodyQ = new THREE.Quaternion();
  private phase = 0; private land = 0; private flip = 1; private flipAxis = 0; private wasGround = true;
  private tails: Tail[] = [];
  private ring: THREE.Mesh | null = null;
  step = 0;
  private skin: THREE.Material;
  constructor(scene: THREE.Object3D, private ghost = false) {
    const mat: THREE.Material = (this.skin = ghost ? ghostMaterial() : bodyMaterial());
    const list = BONE_NAMES.map((n) => { const b = new THREE.Bone(); b.name = n; return b; });
    this.bones = Object.fromEntries(BONE_NAMES.map((n, i) => [n, list[i]])) as Record<BoneName, THREE.Bone>;
    for (const n of BONE_NAMES) {
      const d = BONES[n], at = V(...(d.at as unknown as D3));
      if (d.parent) { at.sub(V(...(BONES[d.parent as BoneName].at as unknown as D3))); this.bones[d.parent as BoneName].add(this.bones[n]); }
      this.bones[n].position.copy(at);
    }
    const mesh = new THREE.SkinnedMesh(bodyGeometry(), mat);
    mesh.add(this.bones.hips); this.bones.hips.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(list)); mesh.frustumCulled = false; mesh.castShadow = !ghost; mesh.receiveShadow = !ghost;
    mesh.position.y = -0.92;
    if (ghost) mesh.renderOrder = 7;
    this.root.add(mesh); this.group.add(this.root); scene.add(this.group);
    if (!ghost) {
      this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.011, 8, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 2.2, 2.6) }));
      this.ring.position.set(0.11, -0.11, 0); this.ring.quaternion.setFromUnitVectors(V(0, 0, 1), V(1, -1, 0).normalize()); this.bones.foreR.add(this.ring);
      const reel = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.062, 0], [0.074, 0.012], [0.074, 0.03], [0.05, 0.034], [0.05, 0.05], [0.066, 0.056], [0.066, 0.07], [0.02, 0.08], [0, 0.08]].map(([x, y]) => new THREE.Vector2(x, y)), 24), new THREE.MeshStandardMaterial({ color: '#e8492c', roughness: 0.35, metalness: 0.3 }));
      reel.rotation.x = Math.PI / 2; reel.position.set(0, 0.1, 0.08); reel.castShadow = true; this.bones.chest.add(reel);
      this.tails = [-0.05, 0.05].map((x, i) => new Tail(scene, x, i));
    }
  }

  /** One-shot flourish after a strong release. */
  flourish(side: number) { this.flip = 0; this.flipAxis = side; }

  update(s: AthleteState, dt: number, t: number) {
    const speed = s.vel.length(), flat = Math.hypot(s.vel.x, s.vel.z);
    if (s.grounded && !this.wasGround) this.land = 1;
    this.wasGround = s.grounded;
    this.land = Math.max(0, this.land - dt * 3.4);

    const w: Partial<Record<PoseName, number>> = {}; let base: Pose | null = null;
    const upQ = new THREE.Quaternion(), fwd = V(-Math.sin(s.facing), 0, -Math.cos(s.facing)), up = V(0, 1, 0);
    if (s.planted && s.line) { // leaning back against the pull, facing the socket
      this.phase -= flat * dt * 1.1; base = run(this.phase, Math.max(flat, 3)); w.crouch = 0.35 + 0.3 * s.tension;
      fwd.set(s.line.x, 0, s.line.z).normalize(); up.addScaledVector(fwd, -0.25 - 0.55 * s.tension).normalize();
    } else if (s.wall) {
      this.phase += flat * dt * 0.95; base = run(this.phase, flat); up.multiplyScalar(0.8).addScaledVector(s.wall, 0.6).normalize(); fwd.set(s.vel.x, 0, s.vel.z);
      const beat = Math.floor(this.phase / Math.PI); if (beat !== this.step) this.step = beat;
    } else if (s.line && !(s.grounded && s.tension < 0.1)) {
      const rising = clamp(s.vel.y / Math.max(8, speed) + 0.3);
      w.tuck = clamp(s.reel * 0.8 + rising * 0.45); w.hang = 1 - w.tuck;
      up.lerp(s.line, 0.55 + 0.4 * s.tension).normalize();
      if (flat > 3) fwd.set(s.vel.x, s.vel.y, s.vel.z);
    } else if (s.grounded) {
      const m = smooth(0.5, 3, flat);
      this.phase += flat * dt * lerp(1.5, 0.92, clamp(flat / 11.5));
      base = run(this.phase, flat); w.idle = 1 - m;
      const beat = Math.floor(this.phase / Math.PI); if (m > 0.5 && beat !== this.step) this.step = beat;
      w.crouch = this.land * this.land;
    } else if (s.diving) { w.dive = 1; if (speed > 6) { up.copy(s.vel).normalize().lerp(V(0, 1, 0), 0.05); fwd.set(s.vel.x, -Math.abs(flat) * 0.4, s.vel.z); if (flat < 2) fwd.set(-Math.sin(s.facing), 0, -Math.cos(s.facing)); fwd.y = -1; } }
    else if (s.braking) { w.brake = 1; }
    else {
      const f = smooth(13, 25, flat);
      w.fly = f; w.rise = (1 - f) * clamp(s.vel.y / 6 + 0.4); w.fall = (1 - f) * (1 - clamp(s.vel.y / 6 + 0.4));
      if (f > 0) { const pitch = clamp(-s.vel.y / Math.max(speed, 1), -0.6, 0.8); up.addScaledVector(fwd, f * (2.6 + pitch * 1.5)).normalize(); }
    }
    // Body frame from up + forward.
    const z = fwd.addScaledVector(up, -fwd.dot(up)); if (z.lengthSq() < 1e-4) z.set(0, 0, -1); z.normalize().negate();
    const x = V(0, 0, 0).crossVectors(up, z).normalize(); upQ.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, z));
    this.bodyQ.slerp(upQ, 1 - Math.exp(-(s.grounded || s.wall ? 16 : 11) * dt));

    this.group.position.copy(s.pos); this.root.quaternion.copy(this.bodyQ);
    if (this.flip < 1) { this.flip = Math.min(1, this.flip + dt * 1.7); const e = 1 - Math.pow(1 - this.flip, 3); this.root.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(V(this.flipAxis ? 0 : 1, this.flipAxis, 0), e * Math.PI * 2)); }
    this.root.position.y = -0.22 * this.land * this.land * (s.grounded ? 1 : 0) + (base ? Math.abs(Math.cos(this.phase)) * 0.05 * clamp(flat / 8) : 0);

    const rate = 1 - Math.exp(-(s.grounded || s.wall ? 24 : 12) * dt);
    this.apply(base, w, rate, t);
    if (s.line && (w.hang !== undefined || s.planted)) this.aimArm(s.line, 1 - Math.exp(-30 * dt));

    this.group.updateMatrixWorld(true);
    this.bones.handR.getWorldPosition(this.hand);
    for (const tail of this.tails) tail.update(this.bones.chest, s.vel, dt, t);
    if (this.ring) (this.ring.material as THREE.MeshBasicMaterial).color.setRGB(0.5 + 1.6 * s.tension, 1.7 + 0.6 * s.tension, 2.3);
  }

  private apply(base: Pose | null, w: Partial<Record<PoseName, number>>, rate: number, t: number) {
    const mix = (k: Exclude<keyof Pose, 'toe'>): THREE.Vector3 => {
      const o = V(0, 0, 0); let sum = 0;
      for (const n in w) { const a = w[n as PoseName]!; if (a > 0) { o.addScaledVector(V(...POSES[n as PoseName][k] as D3), a); sum += a; } }
      if (base && sum < 1) o.addScaledVector(V(...base[k]), 1 - sum);
      return o;
    };
    const sway = Math.sin(t * 1.9) * 0.02, sp = mix('spine'), hd = mix('head');
    const B = new THREE.Quaternion(), chest = new THREE.Quaternion().setFromEuler(new THREE.Euler(-sp.x + sway, sp.y, sp.z));
    this.to('chest', chest, rate); this.to('head', new THREE.Quaternion().setFromEuler(new THREE.Euler(-hd.x - sway, hd.y, hd.z)), rate);
    const limb = (a: BoneName, b: BoneName, parent: THREE.Quaternion) => {
      const wa = new THREE.Quaternion().setFromUnitVectors(REST[a]!, mix(a as 'armR').normalize()), wb = new THREE.Quaternion().setFromUnitVectors(REST[b]!, mix(b as 'foreR').normalize());
      this.to(a, parent.clone().invert().multiply(wa), rate); this.to(b, wa.clone().invert().multiply(wb), rate);
    };
    limb('armR', 'foreR', chest); limb('armL', 'foreL', chest); limb('legR', 'shinR', B); limb('legL', 'shinL', B);
    let toe = base ? base.toe : 0, sum = 0; for (const n in w) { sum += w[n as PoseName]! * POSES[n as PoseName].toe; } toe = base ? lerp(toe, sum, 0.5) : sum;
    const f = new THREE.Quaternion().setFromEuler(new THREE.Euler(-toe * 0.8, 0, 0)); this.to('footR', f, rate); this.to('footL', f, rate);
  }

  private to(n: BoneName, q: THREE.Quaternion, rate: number) { (this.q[n] ??= q.clone()).slerp(q, rate); this.bones[n].quaternion.copy(this.q[n]); }

  /** The line arm points exactly down the line, whatever the body is doing. */
  private aimArm(dir: THREE.Vector3, rate: number) {
    const inv = this.root.quaternion.clone().multiply(this.bones.chest.quaternion).invert(), local = dir.clone().applyQuaternion(inv);
    const q = new THREE.Quaternion().setFromUnitVectors(REST.armR!, local);
    this.q.armR.slerp(q, Math.max(rate, 0.35)); this.bones.armR.quaternion.copy(this.q.armR);
    this.q.foreR.slerp(new THREE.Quaternion(), rate); this.bones.foreR.quaternion.copy(this.q.foreR);
  }

  set visible(v: boolean) { this.group.visible = v; this.tails.forEach((t) => (t.mesh.visible = v)); }
  get isGhost() { return this.ghost; }
  /** A medal's ghost wears its colour; anyone else is warm white. */
  tint(medal: keyof typeof TINT | null) { (this.skin as THREE.ShaderMaterial).uniforms.tint.value.set(...(medal ? TINT[medal] : [1, 0.72, 0.42])); }
  snap(p: THREE.Vector3) { this.group.position.copy(p); this.group.updateMatrixWorld(true); this.tails.forEach((t) => t.reset(this.bones.chest)); }
}

function bodyMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.02, envMapIntensity: 0.9 });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'float rimK = pow(1. - max(dot(normalize(vViewPosition), normal), 0.), 3.); totalEmissiveRadiance += (vec3(.55,.75,.85) * .32 + diffuseColor.rgb * .5) * rimK;');
  };
  return m;
}
const TINT = { gold: [1, 0.68, 0.1], silver: [0.74, 0.86, 1], bronze: [0.95, 0.4, 0.16] } as const;
function ghostMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { tint: { value: new THREE.Vector3(1, 0.72, 0.42) } },
    transparent: true, // solid enough to follow against bright cloud, clear enough not to be mistaken for you
    vertexShader: `#include <common>\n#include <skinning_pars_vertex>\nvarying vec3 n, v; void main(){\n #include <beginnormal_vertex>\n #include <skinbase_vertex>\n #include <skinnormal_vertex>\n #include <begin_vertex>\n #include <skinning_vertex>\n vec4 m = modelViewMatrix * vec4(transformed, 1.); n = normalize(normalMatrix * objectNormal); v = normalize(-m.xyz); gl_Position = projectionMatrix * m; }`,
    fragmentShader: 'uniform vec3 tint; varying vec3 n, v; void main(){ float f = pow(1. - abs(dot(normalize(n), normalize(v))), 1.6); gl_FragColor = vec4(mix(tint * tint * .42, tint * 1.25 + .12, f), .72 + .26 * f); }',
  });
}

/** Verlet streamer off the harness: the most readable speed gauge on screen. */
class Tail {
  mesh: THREE.Mesh; private p: THREE.Vector3[] = []; private o: THREE.Vector3[] = []; private pos: THREE.BufferAttribute; private started = false;
  static N = 13; static L = 0.105;
  constructor(scene: THREE.Object3D, private x: number, private i: number) {
    const N = Tail.N; for (let k = 0; k < N; k++) { this.p.push(V(0, 0, 0)); this.o.push(V(0, 0, 0)); }
    const g = new THREE.BufferGeometry(); this.pos = new THREE.Float32BufferAttribute(new Float32Array(N * 6), 3); g.setAttribute('position', this.pos);
    const col: number[] = [], idx: number[] = [], a = new THREE.Color(i ? '#e8492c' : '#f0703c'), b = new THREE.Color('#f6ead2');
    for (let k = 0; k < N; k++) { const c = k > N - 4 ? b : a; col.push(c.r, c.g, c.b, c.r, c.g, c.b); if (k < N - 1) idx.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(N * 6), 3));
    this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8, emissive: '#3a1208' })); this.mesh.frustumCulled = false; this.mesh.castShadow = true; scene.add(this.mesh);
  }
  private root(chest: THREE.Object3D) { return chest.localToWorld(V(this.x, 0.24, 0.1)); }
  reset(chest: THREE.Object3D) { const r = this.root(chest); this.p.forEach((q, k) => { q.copy(r).add(V(0, -k * Tail.L * 0.6, k * Tail.L * 0.6)); this.o[k].copy(q); }); this.started = true; }
  update(chest: THREE.Object3D, vel: THREE.Vector3, dt: number, t: number) {
    if (!this.started) this.reset(chest);
    const r = this.root(chest), h = Math.min(dt, 1 / 30), sp = vel.length();
    if (r.distanceTo(this.p[0]) > 6) this.reset(chest);
    // Simulated relative to the body, so high speed stretches the streamers rather than exploding them.
    const shift = r.clone().sub(this.p[0]);
    const wind = vel.clone().multiplyScalar(-1.9).add(V(0, -9, 0)), side = V(0, 0, 0).crossVectors(vel, V(0, 1, 0)).normalize();
    for (let k = 0; k < Tail.N; k++) {
      const q = this.p[k], o = this.o[k]; q.add(shift); o.add(shift);
      if (!k) { q.copy(r); o.copy(r); continue; }
      const f = wind.clone().addScaledVector(side, Math.sin(t * (9 + sp * 0.2) - k * 0.85 + this.i * 1.4) * (3 + sp * 0.75)).add(V(0, Math.cos(t * 7.3 - k * 0.7 + this.i) * sp * 0.4, 0));
      const nx = q.clone().multiplyScalar(1 + 0.9).addScaledVector(o, -0.9).addScaledVector(f, h * h); o.copy(q); q.copy(nx);
    }
    for (let it = 0; it < 5; it++) for (let k = 1; k < Tail.N; k++) { const a = this.p[k - 1], b = this.p[k], d = b.clone().sub(a), l = d.length() || 1; d.multiplyScalar((l - Tail.L) / l); if (k === 1) b.sub(d); else { a.addScaledVector(d, 0.5); b.addScaledVector(d, -0.5); } }
    const sideW = V(1, 0, 0).applyQuaternion(chest.getWorldQuaternion(new THREE.Quaternion())), n = this.mesh.geometry.attributes.normal as THREE.BufferAttribute;
    for (let k = 0; k < Tail.N; k++) {
      const w = lerp(0.028, 0.05, k / Tail.N), q = this.p[k]; this.pos.setXYZ(k * 2, q.x - sideW.x * w, q.y - sideW.y * w, q.z - sideW.z * w); this.pos.setXYZ(k * 2 + 1, q.x + sideW.x * w, q.y + sideW.y * w, q.z + sideW.z * w);
      const d = this.p[Math.min(Tail.N - 1, k + 1)].clone().sub(this.p[Math.max(0, k - 1)]), nn = d.cross(sideW).normalize(); n.setXYZ(k * 2, nn.x, nn.y, nn.z); n.setXYZ(k * 2 + 1, nn.x, nn.y, nn.z);
    }
    this.pos.needsUpdate = true; n.needsUpdate = true;
  }
}
