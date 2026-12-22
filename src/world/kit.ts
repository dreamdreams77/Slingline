import { CatmullRomCurve3, Color, Vector3 } from 'three';
import { P, clamp, lerp, rng } from '../core/math';
import type { Anchor, Checkpoint, ColliderMesh, Gate, Lesson, LevelSim, Post, Wind } from './types';

/** Paint. Structures are cream concrete with coral and teal panels; cyan is reserved for the tether. */
export const C = {
  cream: new Color('#eadbbd'), stone: new Color('#cbbda3'), pale: new Color('#f4ead4'),
  coral: new Color('#e2472b'), orange: new Color('#ef7436'), rust: new Color('#a93322'),
  teal: new Color('#187f8f'), deep: new Color('#12505f'), ink: new Color('#24303d'),
  rock: new Color('#8d8375'), rockDark: new Color('#5f5a55'), grass: new Color('#7f9a45'),
};
export type Paint = Color;
export type Layer = 'solid' | 'glow' | 'water' | 'leaf';

export class Mesh {
  pos: number[] = []; nor: number[] = []; col: number[] = []; uv: number[] = [];
}
export type Chunk = Record<Layer, Mesh>;

interface SweepOpts {
  path: Vector3[]; closed?: boolean;
  /** Cross-section, counter-clockwise seen along the path: [right, up]. */
  profile: [number, number][];
  paint: (along: number, side: number, i: number) => Paint;
  up?: Vector3; collide?: boolean; layer?: Layer; caps?: boolean;
  /** Per-point profile scale. */
  scale?: (t: number) => [number, number];
}

const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);

/**
 * Authors a level: every call emits panelled render geometry and, unless told otherwise,
 * the collider built from exactly the same surface.
 */
export class Kit {
  chunks = new Map<string, Chunk>();
  private chunk!: Chunk;
  private hullPos: number[] = [];
  colliders: ColliderMesh[] = [];
  anchors: Anchor[] = []; posts: Post[] = []; gates: Gate[] = []; winds: Wind[] = [];
  checkpoints: Checkpoint[] = []; lessons: Lesson[] = [];
  /** Things the renderer animates or decorates. */
  pennants: { a: Vector3; b: Vector3; n: number; sag: number }[] = [];
  mists: { p: Vector3; r: number }[] = [];
  gateStyles: number[] = [];
  /** Zones whose geometry is authored about the origin and placed every frame. */
  movers = new Map<string, { socket?: number; spin?: { c: Vector3; w: number; phase: number } }>();

  constructor() { this.zone('0'); }

  zone(name: string) {
    let c = this.chunks.get(name);
    if (!c) { c = { solid: new Mesh(), glow: new Mesh(), water: new Mesh(), leaf: new Mesh() }; this.chunks.set(name, c); }
    this.chunk = c;
    return this;
  }

  // --- low level ------------------------------------------------------------

  private quad(l: Layer, p: Vector3[], n: Vector3[], uv: [number, number][], c: Color | Color[], collide: boolean) {
    const m = this.chunk[l];
    const face = v().subVectors(p[1], p[0]).cross(v().subVectors(p[2], p[0]));
    if (face.lengthSq() < 1e-12) face.subVectors(p[2], p[0]).cross(v().subVectors(p[3], p[0]));
    const mid = v().add(n[0]).add(n[1]).add(n[2]).add(n[3]);
    const idx = face.dot(mid) >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    for (const i of idx) {
      const cc = Array.isArray(c) ? c[i] : c;
      m.pos.push(p[i].x, p[i].y, p[i].z); m.nor.push(n[i].x, n[i].y, n[i].z);
      m.uv.push(uv[i][0], uv[i][1]); m.col.push(cc.r, cc.g, cc.b);
      if (collide) this.hullPos.push(p[i].x, p[i].y, p[i].z);
    }
  }

  sweep(o: SweepOpts) {
    const { path, profile, closed = false, collide = true, layer = 'solid' } = o;
    const up = o.up ?? v(0, 1, 0), N = path.length, M = profile.length;
    const frames: { p: Vector3; r: Vector3; u: Vector3; t: Vector3; s: number }[] = [];
    let s = 0;
    for (let i = 0; i < N; i++) {
      const a = path[closed ? (i - 1 + N) % N : Math.max(0, i - 1)], b = path[closed ? (i + 1) % N : Math.min(N - 1, i + 1)];
      const t = v().subVectors(b, a).normalize();
      let r = v().crossVectors(t, up);
      if (r.lengthSq() < 1e-4) r = v(1, 0, 0);
      r.normalize();
      const u = v().crossVectors(r, t).normalize();
      if (i) s += path[i].distanceTo(path[i - 1]);
      frames.push({ p: path[i], r, u, t, s });
    }
    if (closed) { const f = frames[0]; frames.push({ ...f, s: s + path[0].distanceTo(path[N - 1]) }); }
    const at = (f: (typeof frames)[0], j: number, k: number) => {
      const [sx, sy] = o.scale ? o.scale(k / (frames.length - 1)) : [1, 1];
      return v().copy(f.p).addScaledVector(f.r, profile[j % M][0] * sx).addScaledVector(f.u, profile[j % M][1] * sy);
    };
    let run = 0;
    for (let j = 0; j < M; j++) {
      const a = profile[j], b = profile[(j + 1) % M], w = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const nx = (b[1] - a[1]) / w, ny = -(b[0] - a[0]) / w;
      for (let i = 0; i < frames.length - 1; i++) {
        const f = frames[i], g = frames[i + 1];
        const nf = v().addScaledVector(f.r, nx).addScaledVector(f.u, ny), ng = v().addScaledVector(g.r, nx).addScaledVector(g.u, ny);
        this.quad(layer, [at(f, j, i), at(g, j, i + 1), at(g, j + 1, i + 1), at(f, j + 1, i)], [nf, ng, ng, nf],
          [[f.s / 8, run / 8], [g.s / 8, run / 8], [g.s / 8, (run + w) / 8], [f.s / 8, (run + w) / 8]], o.paint((f.s + g.s) / 2, j, i), collide);
      }
      run += w;
    }
    if (!closed && o.caps !== false) for (const [k, sign] of [[0, -1], [frames.length - 1, 1]] as const) {
      const f = frames[k], n = f.t.clone().multiplyScalar(sign);
      const mid = v(); for (let j = 0; j < M; j++) mid.add(at(f, j, k)); mid.multiplyScalar(1 / M);
      for (let j = 0; j < M; j++) this.quad(layer, [mid, at(f, j, k), at(f, j + 1, k), mid], [n, n, n, n],
        [[0, 0], [profile[j][0] / 8, profile[j][1] / 8], [profile[(j + 1) % M][0] / 8, profile[(j + 1) % M][1] / 8], [0, 0]], o.paint(f.s, j, k), collide);
    }
  }

  /** Surface of revolution. Profile runs bottom to top as [radius, y]; few segments give crisp facets. */
  lathe(c: Vector3, profile: [number, number][], seg: number, paint: (ring: number, a: number) => Paint, o: { collide?: boolean; smooth?: boolean; layer?: Layer; spin?: number } = {}) {
    const { collide = true, smooth = seg > 12, layer = 'solid', spin = 0 } = o;
    let run = 0;
    for (let k = 0; k < profile.length - 1; k++) {
      const [r0, y0] = profile[k], [r1, y1] = profile[k + 1], w = Math.hypot(r1 - r0, y1 - y0);
      const nr = (y1 - y0) / w, ny = -(r1 - r0) / w;
      for (let i = 0; i < seg; i++) {
        const a = spin + (i / seg) * Math.PI * 2, b = spin + ((i + 1) / seg) * Math.PI * 2, m = (a + b) / 2;
        const pt = (r: number, y: number, t: number) => v(c.x + Math.cos(t) * r, c.y + y, c.z + Math.sin(t) * r);
        const nn = (t: number) => v(Math.cos(t) * nr, ny, Math.sin(t) * nr);
        const na = nn(smooth ? a : m), nb = nn(smooth ? b : m);
        // Flat decks map in plan so panels do not pinch at the centre.
        const flat = Math.abs(ny) > 0.9, R = Math.max(r0, r1);
        const uv = (r: number, t: number, w2: number): [number, number] => flat ? [(Math.cos(t) * r) / 8, (Math.sin(t) * r) / 8] : [((t - spin) * R) / 8, w2 / 8];
        this.quad(layer, [pt(r0, y0, a), pt(r0, y0, b), pt(r1, y1, b), pt(r1, y1, a)], [na, nb, nb, na],
          [uv(r0, a, run), uv(r0, b, run), uv(r1, b, run + w), uv(r1, a, run + w)], paint(k, i / seg), collide);
      }
      run += w;
    }
  }

  /** Chamfered block between two points. */
  beam(a: Vector3, b: Vector3, w: number, h: number, paint: Paint | ((s: number, j: number) => Paint), o: { collide?: boolean; layer?: Layer; up?: Vector3 } = {}) {
    const q = Math.min(w, h) * 0.18, L = a.distanceTo(b), n = Math.max(1, Math.round(L / 4));
    const path = Array.from({ length: n + 1 }, (_, i) => a.clone().lerp(b, i / n));
    this.sweep({
      path, up: o.up, collide: o.collide, layer: o.layer, paint: typeof paint === 'function' ? (s, j) => paint(s, j) : () => paint,
      profile: [[-w / 2 + q, -h / 2], [w / 2 - q, -h / 2], [w / 2, -h / 2 + q], [w / 2, h / 2 - q], [w / 2 - q, h / 2], [-w / 2 + q, h / 2], [-w / 2, h / 2 - q], [-w / 2, -h / 2 + q]],
    });
  }

  private torus(c: Vector3, axis: Vector3, R: number, r: number, layer: Layer, paint: Paint, seg = 40, collide = false) {
    const [x, y] = basis(axis);
    const path = Array.from({ length: seg }, (_, i) => { const t = (i / seg) * Math.PI * 2; return c.clone().addScaledVector(x, Math.cos(t) * R).addScaledVector(y, Math.sin(t) * R); });
    this.sweep({ path, closed: true, up: axis, layer, collide, paint: () => paint, profile: Array.from({ length: 6 }, (_, j) => { const t = (j / 6) * Math.PI * 2; return [Math.cos(t) * r, Math.sin(t) * r] as [number, number]; }) });
  }

  private closeCollider(post = false, wall = false) {
    if (!this.hullPos.length) return;
    const n = this.hullPos.length / 3;
    this.colliders.push({ vertices: new Float32Array(this.hullPos), indices: Uint32Array.from({ length: n }, (_, i) => i), post, wall });
    this.hullPos = [];
  }

  // --- architecture -----------------------------------------------------------

  /** Round deck on a flared column or a hanging boss. Top surface sits at p.y. */
  deck(p: Vector3, r: number, o: { stem?: 'column' | 'boss' | 'none'; hue?: 'coral' | 'teal'; hub?: boolean } = {}) {
    const { stem = 'column', hue = 'coral', hub = true } = o;
    const A = hue === 'coral' ? C.coral : C.teal, B = hue === 'coral' ? C.teal : C.coral;
    const seg = 48;
    this.lathe(p, [
      [r * 0.42, -r * 0.3 - 1.6], [r * 0.62, -r * 0.2 - 1.2], [r * 0.93, -1.5], [r * 0.99, -1.3], [r, -0.9], [r, -0.35], [r * 0.985, -0.12], [r * 0.965, 0],
      [r * 0.82, 0], [r * 0.62, 0], [r * 0.34, 0], [r * 0.3, 0], [0, 0],
    ], seg, (k, a) => {
      const s = Math.floor(a * 12);
      return [C.ink, C.stone, C.ink, C.ink, s % 4 === 0 ? A : B, C.cream, C.pale, A, s % 3 === 0 ? C.stone : C.cream, s % 4 === 1 ? C.deep : C.ink, A, C.ink][k] ?? C.cream;
    });
    if (hub) this.torus(p.clone().add(v(0, 0.02, 0)), v(0, 1, 0), r * 0.32, 0.05, 'glow', C.pale, 48);
    if (stem === 'column') this.column(v(p.x, 0, p.z), p.y - r * 0.3 - 1.4, r * 0.4, A);
    if (stem === 'boss') this.lathe(p, [[0, -r * 0.3 - 7.5], [r * 0.12, -r * 0.3 - 6], [r * 0.2, -r * 0.3 - 3.2], [r * 0.42, -r * 0.3 - 1.6]], 8, (k) => [C.ink, A, C.stone][k]);
  }

  /** Octagonal shaft rising out of the cloud. */
  column(at: Vector3, top: number, r: number, hue = C.coral, o: { bottom?: number; cap?: boolean; collide?: boolean } = {}) {
    const bottom = o.bottom ?? -85, H = top - bottom;
    const c = v(at.x, bottom, at.z), bands: [number, number][] = [[r * 1.5, 0]];
    const n = Math.max(3, Math.round(H / 11));
    for (let i = 0; i < n; i++) {
      const y = (H * i) / n, y2 = (H * (i + 1)) / n, w = r * lerp(1.18, 0.96, i / n);
      bands.push([w, y + 0.5], [w, y2 - 0.9], [w * 1.12, y2 - 0.6], [w * 1.12, y2 - 0.15]);
    }
    if (o.cap) bands.push([r * 1.4, H + 0.6], [r * 1.4, H + 1.5], [r * 1.1, H + 2], [0, H + 2]);
    else bands.push([r * 1.05, H]);
    this.lathe(c, bands, 8, (k, a) => {
      const f = Math.floor(a * 8), m = (k - 1) % 4, i = (k - 1) >> 2;
      if (m === 2 || m === 3 || m === 1) return C.ink;
      // Whole tiers carry the paint; plain concrete between them keeps the skyline calm.
      if (i % 4 === 1) return f % 4 === 3 ? C.cream : hue;
      return i % 4 === 3 && f % 4 === 0 ? (hue === C.teal ? C.coral : C.teal) : f % 2 ? C.cream : C.stone;
    }, { smooth: false, collide: o.collide });
  }

  /** Horseshoe arch across the path. Returns the crown's underside. */
  arch(c: Vector3, half: number, dir: Vector3, o: { w?: number; h?: number; hue?: Paint; legs?: number } = {}) {
    const { w = 5, h = 3.6, hue = C.coral, legs = -85 } = o;
    const side = v().crossVectors(dir, v(0, 1, 0)).normalize(), path: Vector3[] = [];
    const base = c.y - half;
    for (let y = legs; y < base; y += 9) path.push(c.clone().addScaledVector(side, -half * lerp(1.16, 1, (y - legs) / (base - legs))).setY(y));
    for (let i = 0; i <= 28; i++) { const t = Math.PI * (1 - i / 28); path.push(c.clone().addScaledVector(side, Math.cos(t) * half).setY(base + Math.sin(t) * half)); }
    const down: Vector3[] = [];
    for (let y = legs; y < base; y += 9) down.push(c.clone().addScaledVector(side, half * lerp(1.16, 1, (y - legs) / (base - legs))).setY(y));
    path.push(...down.reverse());
    const D = dir.clone().normalize();
    // Section: x is along travel, y points out of the curve.
    this.sweep({
      path, up: D, profile: archProfile(h, w), scale: (t) => { const k = 1 + 0.5 * Math.pow(Math.abs(t - 0.5) * 2, 2.5); return [k, k]; },
      paint: (s, j) => {
        const b = Math.floor(s / 8);
        if (j === 0 || j === 4) return b % 3 === 0 ? hue : b % 3 === 1 ? C.cream : hue; // broad faces
        if (j === 2) return b % 4 === 0 ? C.teal : C.cream; // inner
        if (j === 6) return b % 2 ? C.stone : C.cream; // outer
        return C.ink;
      },
    });
    return c.clone();
  }

  /** Monumental free-standing ring with four clamps. */
  ring(c: Vector3, dir: Vector3, R: number, w: number, hue = C.orange, collide = true) {
    const [x, y] = basis(dir), n = Math.max(32, Math.round((R * Math.PI * 2) / 4 / 4) * 4);
    const path = Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2; return c.clone().addScaledVector(x, Math.cos(t) * R).addScaledVector(y, Math.sin(t) * R); });
    this.sweep({ path, closed: true, up: dir, collide, profile: archProfile(w * 0.72, w),
      paint: (_s, j, i) => (j % 2 ? C.ink : j === 2 ? (i % 8 < 2 ? C.teal : C.cream) : j === 6 ? C.cream : i % 8 < 5 ? hue : C.cream) });
    for (let k = 0; k < 4; k++) {
      const t = (k / 4) * Math.PI * 2 + Math.PI / 4, o = v().addScaledVector(x, Math.cos(t)).addScaledVector(y, Math.sin(t));
      this.beam(c.clone().addScaledVector(o, R - w * 0.62), c.clone().addScaledVector(o, R + w * 0.75), w * 0.9, w * 1.25, C.ink, { collide, up: dir });
    }
  }

  /** Raised running track with kerbs, following a smooth curve. */
  track(points: Vector3[], width: number, o: { hue?: Paint; piers?: number; step?: number } = {}) {
    const curve = new CatmullRomCurve3(points, false, 'centripetal'), L = curve.getLength(), n = Math.max(4, Math.round(L / (o.step ?? 3)));
    const path = curve.getSpacedPoints(n), hue = o.hue ?? C.coral, w = width / 2;
    this.sweep({
      path,
      profile: [[-w * 0.45, -2.1], [w * 0.45, -2.1], [w + 0.4, -0.75], [w + 0.4, 0.2], [w + 0.1, 0.42], [w - 0.35, 0.42], [w - 0.75, 0], [w * 0.18, 0], [-w * 0.18, 0], [-w + 0.75, 0], [-w + 0.35, 0.42], [-w - 0.1, 0.42], [-w - 0.4, 0.2], [-w - 0.4, -0.75]],
      paint: (s, j) => {
        const b = Math.floor(s / 8);
        if (j === 3 || j === 4 || j === 5 || j === 9 || j === 10 || j === 11) return b % 5 === 4 ? C.teal : hue;
        if (j === 7) return b % 2 ? C.pale : C.ink;
        if (j === 6 || j === 8) return b % 3 ? C.cream : C.stone;
        if (j === 2 || j === 12) return b % 3 === 0 ? C.deep : C.stone;
        return C.stone;
      },
    });
    if (o.piers) for (let d = o.piers / 2; d < L; d += o.piers) { const p = curve.getPointAt(d / L); this.column(p, p.y - 2.2, 1.7, hue); }
    return curve;
  }

  /** Curved wall panel standing beside the line: a slice of a huge bowl. */
  sail(c: Vector3, R: number, from: number, to: number, height: number, lean = 0.55) {
    const n = 18, prof: [number, number][] = [];
    for (let i = 0; i <= 7; i++) { const t = (i / 7) * 1.25; prof.push([-(1 - Math.cos(t)) * height * lean, Math.sin(t) * height]); }
    const back = prof.map(([a, b], i) => [a + 1.6 + (7 - i) * 0.35, b - 0.2] as [number, number]).reverse();
    const path = Array.from({ length: n + 1 }, (_, i) => { const a = lerp(from, to, i / n); return v(c.x + Math.cos(a) * R, c.y, c.z + Math.sin(a) * R); });
    this.sweep({ path, profile: [...prof, ...back].reverse() as [number, number][], paint: (_s, j, i) => {
      const k = Math.floor(i / 3);
      return j >= 8 ? [C.coral, C.cream, C.teal, C.cream, C.coral, C.stone][(k + (j >> 1)) % 6] : C.stone;
    } });
  }

  // --- interactive pieces -------------------------------------------------------

  /** Hanging anchor socket. `from` draws the bracket it hangs by. */
  anchor(id: string, p: Vector3, from?: Vector3) {
    this.anchors.push({ id, kind: 'point', a: p });
    this.lathe(p, [[0.1, -0.55], [0.62, -0.3], [0.72, 0], [0.62, 0.3], [0.1, 0.55]], 16, () => C.pale, { layer: 'glow', collide: false });
    this.torus(p, v(0, 1, 0), 1.35, 0.16, 'glow', C.pale, 28);
    this.lathe(p, [[0.95, 0.5], [1.5, 0.75], [1.5, 1.25], [0.6, 1.7], [0.35, 2.2]], 8, (k) => (k === 1 ? C.coral : C.ink), { collide: false });
    if (from) this.beam(p.clone().add(v(0, 1.7, 0)), from, 0.55, 0.55, C.ink, { collide: false, up: v(1, 0, 0) });
  }

  private mover(key: string, to: { socket?: number; spin?: { c: Vector3; w: number; phase: number } }, build: () => void) {
    const home = this.chunk; this.zone('mover:' + key); this.movers.set('mover:' + key, to); build(); this.chunk = home;
  }
  private socketShape(fragile = false) {
    const o = v(), g = fragile ? C.orange : C.pale;
    if (fragile) { // a split cage round an amber bead: reads as delicate
      this.lathe(o, [[0, -0.5], [0.42, 0], [0, 0.5]], 6, () => g, { layer: 'glow', collide: false });
      for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283, r = (y: number, k: number) => v(Math.cos(a) * k, y, Math.sin(a) * k); this.beam(r(-0.7, 0.35), r(0, 1.15), 0.12, 0.12, C.ink, { collide: false }); this.beam(r(0, 1.15), r(1.1, 0.3), 0.12, 0.12, C.ink, { collide: false }); }
    } else { this.lathe(o, [[0.1, -0.55], [0.62, -0.3], [0.72, 0], [0.62, 0.3], [0.1, 0.55]], 16, () => g, { layer: 'glow', collide: false }); }
    this.torus(o, v(0, 1, 0), 1.35, 0.16, 'glow', g, 28);
    this.lathe(o, [[0.95, 0.5], [1.5, 0.75], [1.5, 1.25], [0.6, 1.7], [0.35, 2.2]], 8, (k) => (k === 1 ? (fragile ? C.orange : C.coral) : C.ink), { collide: false });
  }

  /** A socket on a rail: hang from it and it runs from a to b. `off` is where the rail sits, clear of the hanging line. */
  slider(id: string, a: Vector3, b: Vector3, speed: number, mount?: Vector3) {
    const i = this.anchors.push({ id, kind: 'point', a, slide: { to: b, speed } }) - 1, up = v(0, 2.3, 0), d = b.clone().sub(a).normalize(), side = Math.abs(d.y) > 0.8;
    const off = mount ?? up;
    this.beam(a.clone().add(off).addScaledVector(d, -2), b.clone().add(off).addScaledVector(d, 2), 1.1, 0.8, (s) => (Math.floor(s / 4) % 2 ? C.teal : C.cream), { collide: false, up: side ? v(1, 0, 0) : undefined });
    this.beam(a.clone().add(off).addScaledVector(d, -1), b.clone().add(off).addScaledVector(d, 1), 0.3, 1.3, C.pale, { layer: 'glow', collide: false, up: side ? v(1, 0, 0) : undefined });
    for (const [p, s] of [[a, -1], [b, 1]] as const) this.beam(p.clone().add(off).addScaledVector(d, s * 2), p.clone().add(off).addScaledVector(d, s * 3), 2.2, 2.2, C.coral, { collide: false, up: side ? v(1, 0, 0) : undefined });
    this.mover(id, { socket: i }, () => { this.socketShape(); this.beam(v(0, 1.4, 0), off.clone(), 0.5, 0.5, C.ink, { collide: false, up: v(1, 0, 0) }); });
  }

  /** Sockets on a turning crown: the wheel lends you its speed. */
  carousel(id: string, c: Vector3, r: number, n: number, w: number, hue = C.coral, phase = 0) {
    for (let k = 0; k < n; k++) {
      const ph = phase + (k / n) * Math.PI * 2, i = this.anchors.push({ id: `${id}.${k}`, kind: 'point', a: v(c.x + Math.cos(ph) * r, c.y, c.z + Math.sin(ph) * r), orbit: { c, r, w, phase: ph } }) - 1;
      this.mover(`${id}.${k}`, { socket: i }, () => this.socketShape());
    }
    this.mover(id, { spin: { c, w, phase } }, () => {
      this.lathe(v(0, 3, 0), [[0.5, -1.4], [2.6, -0.6], [2.8, 0.4], [1.4, 1.4], [0.3, 4]], 12, (k, a) => (k === 1 ? (Math.floor(a * 12) % 2 ? hue : C.cream) : C.ink), { collide: false });
      this.torus(v(0, 3.1, 0), v(0, 1, 0), r * 0.62, 0.32, 'solid', hue, 40);
      for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, o = v(Math.cos(a), 0, Math.sin(a)); this.beam(o.clone().multiplyScalar(2).setY(3.1), o.clone().multiplyScalar(r + 0.8).setY(3.1), 0.9, 0.9, (s) => (Math.floor(s / 3) % 2 ? hue : C.cream), { collide: false }); this.beam(o.clone().multiplyScalar(r).setY(3), o.clone().multiplyScalar(r).setY(1.8), 0.5, 0.5, C.ink, { collide: false, up: v(1, 0, 0) }); }
    });
  }

  /** Holds for a moment, then lets go of you. */
  fragile(id: string, p: Vector3, from?: Vector3, hold = 1.5) {
    const i = this.anchors.push({ id, kind: 'point', a: p, brittle: hold }) - 1;
    this.mover(id, { socket: i }, () => this.socketShape(true));
    if (from) this.beam(p.clone().add(v(0, 2, 0)), from, 0.35, 0.35, C.ink, { collide: false, up: v(1, 0, 0) });
  }

  /** Runnable wall. Two bright lines at hip height are the promise: feet here. `p.y` is the panel's middle. */
  runWall(points: Vector3[], height: number, hue = C.coral, piers = 26) {
    this.closeCollider();
    const curve = new CatmullRomCurve3(points, false, 'centripetal'), L = curve.getLength(), path = curve.getSpacedPoints(Math.max(4, Math.round(L / 2.5))), H = height / 2;
    this.sweep({ path, profile: [[-0.6, -H], [0.6, -H], [0.9, -H + 0.5], [0.9, -H * 0.3], [0.9, H * 0.3], [0.9, H - 0.5], [0.6, H], [-0.6, H], [-0.9, H - 0.5], [-0.9, H * 0.3], [-0.9, -H * 0.3], [-0.9, -H + 0.5]],
      paint: (s, j) => { const b = Math.floor(s / 5) % 6; if (j === 3 || j === 9) return b % 2 ? C.cream : C.pale; if (j === 2 || j === 10) return b < 2 ? hue : C.stone; if (j === 4 || j === 8) return b === 3 ? hue : C.cream; return C.ink; } });
    this.closeCollider(false, true);
    for (const y of [-H * 0.3, H * 0.3]) this.sweep({ path: path.map((p) => p.clone().add(v(0, y, 0))), layer: 'glow', collide: false, paint: () => C.pale, profile: [[-1, -0.09], [1, -0.09], [1, 0.09], [-1, 0.09]] });
    if (piers) for (let d = Math.min(piers / 2, L / 2); d < L; d += piers) { const p = curve.getPointAt(d / L); this.column(p, p.y - H + 0.3, 1.6, hue); }
    this.closeCollider();
  }

  /** Glowing rail: the tether bites anywhere along it. */
  rail(id: string, a: Vector3, b: Vector3) {
    this.anchors.push({ id, kind: 'line', a, b });
    const n = 6, path = Array.from({ length: n + 1 }, (_, i) => a.clone().lerp(b, i / n));
    this.sweep({ path, layer: 'glow', collide: false, paint: () => C.pale, profile: hex(0.26) });
    const up = v(0, 1.05, 0);
    this.beam(a.clone().add(up), b.clone().add(up), 1.5, 1.1, (s) => (Math.floor(s / 4) % 2 ? C.coral : C.cream), { collide: false });
    for (let i = 0; i <= n; i++) this.beam(path[i].clone(), path[i].clone().add(up), 0.3, 0.3, C.ink, { collide: false, up: v(1, 0, 0) });
  }

  /** Wrap post: smooth, glossy, banded with cyan grooves. Collars are biteable all the way round. */
  post(id: string, at: Vector3, r: number, y0: number, y1: number, collars: number[], hue = C.coral) {
    this.closeCollider();
    const b = v(at.x, y0, at.z), H = y1 - y0;
    this.posts.push({ id, base: b, height: H, radius: r });
    const ring: [number, number][] = [[0, 0], [r, 0]];
    const cuts = Math.max(2, Math.round(H / 5));
    for (let i = 1; i <= cuts; i++) ring.push([r, (H * i) / cuts]);
    ring.push([0, H]);
    this.lathe(b, ring, 28, (k) => (k % 3 === 0 ? C.cream : hue));
    this.closeCollider(true);
    // Flared feet and crown keep the line from slipping off, and mark this as a post at a glance.
    this.lathe(b, [[r, 0], [r * 1.05, -0.6], [r * 1.7, -1.2], [r * 1.7, -2.2], [r * 1.1, -3.2]].reverse() as [number, number][], 28, (k) => (k === 1 ? C.teal : C.ink));
    this.lathe(v(b.x, y1, b.z), [[r * 1.0, 0], [r * 1.65, 0.7], [r * 1.65, 1.7], [r * 1.2, 2.3], [r * 0.5, 2.4], [0.25, 6]], 28, (k) => (k === 1 ? C.teal : k === 4 ? C.coral : C.ink));
    this.column(at, y0 - 3, r * 0.95, C.teal);
    this.closeCollider();
    for (let y = 2; y < H - 1; y += 3) this.torus(v(b.x, y0 + y, b.z), v(0, 1, 0), r + 0.01, 0.035, 'glow', C.pale, 32);
    collars.forEach((y, k) => {
      this.torus(v(at.x, y, at.z), v(0, 1, 0), r + 0.1, 0.24, 'glow', C.pale, 36);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        this.anchors.push({ id: `${id}.${k}.${i}`, kind: 'point', a: v(at.x + Math.cos(a) * (r + 0.32), y, at.z + Math.sin(a) * (r + 0.32)) });
      }
    });
  }

  /** Gates come in three silhouettes so a line of them never reads as a row of rings. */
  gate(p: Vector3, dir: Vector3, radius = 4.2, style = 0) {
    const d = dir.clone().normalize();
    this.gates.push({ pos: p, dir: d, radius: radius + 0.6 }); this.gateStyles.push(style);
    const [x, y] = basis(d), R = radius + 0.5;
    if (style === 0) {
      this.ring(p, d, R + 0.5, 1.2, C.coral, false);
    } else if (style === 1) { // wishbone: two horns, open at the top
      for (const s of [-1, 1]) {
        const path = Array.from({ length: 15 }, (_, i) => { const t = -Math.PI / 2 + s * (i / 14) * 2.45, k = R + 0.4 + (i / 14) * 0.9; return p.clone().addScaledVector(x, Math.cos(t) * k).addScaledVector(y, Math.sin(t) * k); });
        this.sweep({ path, up: d, collide: false, profile: archProfile(0.9, 1.3), scale: (t) => [1.2 - t * 0.95, 1.2 - t * 0.95], paint: (_s, j, i) => (j % 2 ? C.ink : i % 5 < 3 ? C.teal : C.cream) });
      }
      this.beam(p.clone().addScaledVector(y, -R - 0.2), p.clone().addScaledVector(y, -R - 4.5), 1.1, 1.1, C.ink, { collide: false, up: v(1, 0, 0) });
    } else { // twin blades
      for (const s of [-1, 1]) {
        const path = Array.from({ length: 12 }, (_, i) => { const t = i / 11 - 0.5; return p.clone().addScaledVector(x, s * (R + 0.6 - 5 * t * t)).addScaledVector(y, t * R * 2.7); });
        this.sweep({ path, up: d, collide: false, profile: archProfile(0.9, 2.2), scale: (t) => { const k = 0.25 + Math.sin(t * Math.PI) * 0.95; return [k, k]; }, paint: (_s, j, i) => (j % 2 ? C.ink : i % 4 < 2 ? C.orange : C.cream) });
      }
    }
  }

  wind(a: Vector3, b: Vector3, radius: number, speed: number, accel = 60) {
    this.winds.push({ a, b, radius, speed, accel });
    const d = v().subVectors(b, a).normalize();
    // Vane collar at the mouth so the stream has a visible source.
    const [x, y] = basis(d);
    const path = Array.from({ length: 36 }, (_, i) => { const t = (i / 36) * Math.PI * 2; return a.clone().addScaledVector(x, Math.cos(t) * (radius + 0.8)).addScaledVector(y, Math.sin(t) * (radius + 0.8)); });
    this.sweep({ path, closed: true, up: d, collide: false, profile: archProfile(0.8, 2.2), paint: (_s, j, i) => (j % 2 ? C.ink : i % 6 < 3 ? C.teal : C.pale) });
  }

  /** Crosswind across a stretch of course. Streaks swell with it so the lull can be read. */
  gust(a: Vector3, b: Vector3, radius: number, accel: number, period: number, phase = 0) { this.winds.push({ a, b, radius, speed: 34, accel, gust: { period, phase } }); }

  checkpoint(c: Omit<Checkpoint, 'dir'> & { dir: Vector3 }) { this.checkpoints.push({ ...c, dir: c.dir.clone().normalize() }); }

  // --- landscape ------------------------------------------------------------------

  /** Floating crag: flat meadow on top, torn rock beneath. */
  island(p: Vector3, r: number, seed: number, o: { trees?: number; fall?: number; collide?: boolean; depth?: number } = {}) {
    const rnd = rng(seed), seg = 22, rings = 8, depth = o.depth ?? r * 1.5;
    const ph = Array.from({ length: 6 }, () => rnd() * 6.28);
    const wob = (a: number, k: number) => 1 + 0.13 * Math.sin(a * 2 + ph[0] + k * 0.4) + 0.09 * Math.sin(a * 5 + ph[1] - k) + 0.07 * Math.sin(a * 9 + ph[2] + k * 2.1);
    const pt = (i: number, k: number) => {
      const a = ((i % seg) / seg) * Math.PI * 2;
      if (k === 0) return p.clone().add(v(0, 0.25, 0));
      if (k === 1) return v(p.x + Math.cos(a) * r * 0.9 * wob(a, 0), p.y, p.z + Math.sin(a) * r * 0.9 * wob(a, 0));
      const t = (k - 2) / (rings - 2), rr = r * Math.pow(1 - t, 0.75) * wob(a, k) * (k === 2 ? 1 : 0.95);
      return v(p.x + Math.cos(a) * rr, p.y - 0.7 - depth * Math.pow(t, 1.25) - 1.6 * Math.sin(a * 7 + k * 3 + ph[3]) * (k > 2 ? 1 : 0), p.z + Math.sin(a) * rr);
    };
    for (let k = 0; k < rings; k++) for (let i = 0; i < seg; i++) {
      const q = [pt(i, k), pt(i + 1, k), pt(i + 1, k + 1), pt(i, k + 1)];
      const n = v().subVectors(q[2], q[0]).cross(v().subVectors(q[3], q[1])).normalize();
      const out = k < 2 ? v(0, 1, 0) : v().subVectors(q[0], v(p.x, q[0].y + r * 0.25 * (k / rings), p.z)).setY(-0.2);
      if (n.dot(out) < 0) n.negate();
      const c = k < 1 ? C.grass : k === 1 ? C.grass.clone().multiplyScalar(0.8) : C.rock.clone().lerp(C.rockDark, clamp(k / rings + (rnd() - 0.5) * 0.35));
      const uv = q.map((s) => (k < 2 ? [s.x / 8, s.z / 8] : [(Math.atan2(s.z - p.z, s.x - p.x) * r) / 8, s.y / 8]) as [number, number]);
      this.quad('solid', q, [n, n, n, n], uv, c, o.collide !== false);
    }
    for (let i = 0; i < (o.trees ?? 0); i++) { const a = rnd() * 6.28, d = r * (0.35 + rnd() * 0.45); this.tree(v(p.x + Math.cos(a) * d, p.y, p.z + Math.sin(a) * d), 2.4 + rnd() * 2.4, seed * 7 + i); }
    if (o.fall !== undefined) this.waterfall(v(p.x + Math.cos(o.fall) * r * 0.93, p.y + 0.3, p.z + Math.sin(o.fall) * r * 0.93), o.fall, r * 0.32);
  }

  tree(p: Vector3, h: number, seed: number) {
    const rnd = rng(seed), lean = v((rnd() - 0.5) * 0.8, h, (rnd() - 0.5) * 0.8), top = p.clone().add(lean);
    this.sweep({ path: [p.clone().add(v(0, -0.4, 0)), p.clone().addScaledVector(lean, 0.5).add(v(0.15, 0, 0)), top], profile: hex(0.2 * (h / 3)), scale: (t) => [1.4 - t, 1.4 - t], collide: false, paint: () => C.rockDark, up: v(1, 0, 0) });
    const leafM = this.chunk.leaf;
    for (let b = 0; b < 4; b++) {
      const c = top.clone().add(v((rnd() - 0.5) * h * 0.75, (rnd() - 0.35) * h * 0.4, (rnd() - 0.5) * h * 0.75)), R = h * (0.3 + rnd() * 0.16);
      for (let i = 0; i < 34; i++) {
        const u = rnd() * 2 - 1, a = rnd() * 6.283, s = Math.sqrt(1 - u * u), n = v(s * Math.cos(a), u * 0.75, s * Math.sin(a)).normalize();
        const q = c.clone().addScaledVector(n, R * (0.75 + rnd() * 0.3)), [x, y] = basis(n.clone().add(v(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5)).normalize()), z = R * 0.62;
        const shade = clamp(0.45 + n.y * 0.4 + rnd() * 0.2, 0.25, 1), col = new Color('#5f8f35').lerp(new Color('#b9bd4a'), shade * 0.55).multiplyScalar(0.5 + shade * 0.6);
        const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i2, j2]) => q.clone().addScaledVector(x, i2 * z).addScaledVector(y, j2 * z)), uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
        for (const k of [0, 1, 2, 0, 2, 3]) { leafM.pos.push(cs[k].x, cs[k].y, cs[k].z); leafM.nor.push(n.x, n.y, n.z); leafM.uv.push(uv[k][0], uv[k][1]); leafM.col.push(col.r, col.g, col.b); }
      }
    }
  }

  waterfall(p: Vector3, angle: number, width: number, drop = 75) {
    const out = v(Math.cos(angle), 0, Math.sin(angle)), side = v(-out.z, 0, out.x), n = 14;
    const row = (i: number) => { const t = i / n; return p.clone().addScaledVector(out, 1 + 4.5 * Math.sqrt(t)).setY(p.y - drop * t * t - 1.2 * t); };
    for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) {
      const w = (k: number, i2: number) => side.clone().multiplyScalar(((k / 5) - 0.5) * width * (1 + (i2 / n) * 0.35)).addScaledVector(out, Math.cos(((k / 5) - 0.5) * 3) * 0.8);
      const a = row(i), b = row(i + 1);
      this.quad('water', [a.clone().add(w(j, i)), a.clone().add(w(j + 1, i)), b.clone().add(w(j + 1, i + 1)), b.clone().add(w(j, i + 1))], [out, out, out, out],
        [[j / 5, i / n], [(j + 1) / 5, i / n], [(j + 1) / 5, (i + 1) / n], [j / 5, (i + 1) / n]], C.pale, false);
    }
    this.mists.push({ p: row(n).setY(Math.max(p.y - drop, -50)), r: width * 1.4 });
  }

  /** Distant city cluster: silhouettes only, no colliders. */
  citadel(c: Vector3, s: number, seed: number) {
    const rnd = rng(seed);
    this.island(v(c.x, c.y, c.z), 34 * s, seed, { collide: false, trees: 0, fall: rnd() * 6.28, depth: 46 * s });
    for (let i = 0; i < 9; i++) {
      const a = rnd() * 6.28, d = i ? (8 + rnd() * 22) * s : 0, h = (i ? 14 + rnd() * 34 : 78) * s, r = (i ? 2.4 + rnd() * 3 : 6) * s;
      const at = v(c.x + Math.cos(a) * d, 0, c.z + Math.sin(a) * d);
      this.column(at, c.y + h, r, rnd() > 0.4 ? C.coral : C.teal, { bottom: c.y - 2, cap: true, collide: false });
      if (i < 5) this.lathe(v(at.x, c.y + h * (0.45 + rnd() * 0.3), at.z), [[r, -4 * s], [r * 2.6, -1 * s], [r * 2.7, 0], [r, 0.2 * s]], 20, (k) => [C.stone, C.coral, C.cream][k], { collide: false });
    }
    this.ring(v(c.x + 20 * s, c.y + 38 * s, c.z), v(rnd() - 0.5, 0.15, 1).normalize(), 19 * s, 3.4 * s, C.orange, false);
    this.ring(v(c.x - 17 * s, c.y + 24 * s, c.z + 8 * s), v(1, 0.3, rnd() - 0.5).normalize(), 12 * s, 2.6 * s, C.coral, false);
    const pts = Array.from({ length: 34 }, (_, i) => { const t = (i / 33) * Math.PI * 3.4; return v(c.x + Math.cos(t) * (30 - i * 0.45) * s, c.y + (4 + i * 1.1) * s, c.z + Math.sin(t) * (30 - i * 0.45) * s); });
    this.sweep({ path: pts, collide: false, profile: [[-3 * s, -1.2 * s], [3 * s, -1.2 * s], [3.4 * s, 0.6 * s], [-3.4 * s, 0.6 * s]], paint: (_s, j, i) => (j === 2 ? C.cream : i % 6 < 4 ? C.coral : C.cream) });
  }

  /** Slack cable strung with pennants. */
  cable(a: Vector3, b: Vector3, sag: number, n = 10) {
    const path = Array.from({ length: 17 }, (_, i) => { const t = i / 16; return a.clone().lerp(b, t).add(v(0, -sag * 4 * t * (1 - t), 0)); });
    this.sweep({ path, collide: false, profile: hex(0.09), paint: () => C.ink, caps: false });
    if (n) this.pennants.push({ a, b, n, sag }); // renderer re-derives the curve
  }

  finishLevel(id: string, name: string, finish: boolean, medals?: LevelSim['medals']): LevelSim {
    this.closeCollider();
    return { id, name, finish, medals, colliders: this.colliders, anchors: this.anchors, posts: this.posts, gates: this.gates, winds: this.winds, checkpoints: this.checkpoints, lessons: this.lessons };
  }
}

export interface BuiltLevel { sim: LevelSim; kit: Kit }

const hex = (r: number) => Array.from({ length: 6 }, (_, j) => { const t = (j / 6) * Math.PI * 2; return [Math.cos(t) * r, Math.sin(t) * r] as [number, number]; });

/** Chamfered slab, x across thickness, y along depth. Sides 0/4 are the broad faces. */
function archProfile(t: number, d: number): [number, number][] {
  const q = Math.min(t, d) * 0.16, a = t / 2, b = d / 2;
  return [[-a + q, -b], [a - q, -b], [a, -b + q], [a, b - q], [a - q, b], [-a + q, b], [-a, b - q], [-a, -b + q]];
}

/** Two axes perpendicular to n; the second leans toward world up. */
export function basis(n: Vector3): [Vector3, Vector3] {
  const x = v().crossVectors(Math.abs(n.y) > 0.95 ? v(1, 0, 0) : v(0, 1, 0), n).normalize();
  return [x, v().crossVectors(n, x).normalize()];
}
export { P };
