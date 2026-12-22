import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/math';

/** Bones in creation order; parents always come first. Rest pose stands at y=0 facing -Z, arms at 45°. */
export const BONES = {
  hips: { parent: '', at: [0, 0.96, 0] }, chest: { parent: 'hips', at: [0, 1.13, 0] }, head: { parent: 'chest', at: [0, 1.5, 0] },
  armR: { parent: 'chest', at: [0.18, 1.41, 0] }, foreR: { parent: 'armR', at: [0.375, 1.215, 0] }, handR: { parent: 'foreR', at: [0.55, 1.04, 0] },
  armL: { parent: 'chest', at: [-0.18, 1.41, 0] }, foreL: { parent: 'armL', at: [-0.375, 1.215, 0] }, handL: { parent: 'foreL', at: [-0.55, 1.04, 0] },
  legR: { parent: 'hips', at: [0.1, 0.93, 0] }, shinR: { parent: 'legR', at: [0.11, 0.52, -0.01] }, footR: { parent: 'shinR', at: [0.115, 0.11, 0.01] },
  legL: { parent: 'hips', at: [-0.1, 0.93, 0] }, shinL: { parent: 'legL', at: [-0.11, 0.52, -0.01] }, footL: { parent: 'shinL', at: [-0.115, 0.11, 0.01] },
} as const;
export type BoneName = keyof typeof BONES;
export const BONE_NAMES = Object.keys(BONES) as BoneName[];

const col = (h: string) => new THREE.Color(h);
const K = {
  suit: col('#eadcc2'), coral: col('#e8492c'), teal: col('#14707f'), ink: col('#1f2a36'), pants: col('#263545'),
  skin: col('#a9693f'), hair: col('#2b1c22'), hairTip: col('#e8603a'), sole: col('#f4ead8'), visor: col('#0d3b48'),
};

interface Prim { bone: BoneName; a: THREE.Vector3; b: THREE.Vector3; r0: number; r1: number; sx: number; sz: number; tag: string }
const prims: Prim[] = [];
const cap = (bone: BoneName, a: number[], b: number[], r0: number, r1: number, tag: string, sx = 1, sz = 1) =>
  prims.push({ bone, a: new THREE.Vector3(...a), b: new THREE.Vector3(...b), r0, r1, sx, sz, tag });

// Torso: broad shoulders, narrow waist, a wind-shell cut short over the harness.
cap('hips', [-0.055, 0.94, 0], [0.055, 0.94, 0], 0.112, 0.112, 'pants', 1, 0.95);
cap('hips', [0, 1.0, 0], [0, 1.1, 0], 0.105, 0.1, 'belt', 1.12, 0.92);
cap('chest', [0, 1.13, 0], [0, 1.28, -0.005], 0.1, 0.128, 'top', 1.12, 0.86);
cap('chest', [-0.09, 1.37, 0], [0.09, 1.37, 0], 0.098, 0.098, 'top', 1, 0.96);
cap('chest', [0, 1.4, 0], [0, 1.52, 0.0], 0.055, 0.048, 'neck');
// Head: visor band, swept crest of hair.
cap('head', [0, 1.62, 0.012], [0, 1.655, -0.005], 0.1, 0.108, 'head', 0.92, 1.06);
cap('head', [0, 1.575, -0.045], [0, 1.6, -0.04], 0.05, 0.06, 'head', 0.95, 1);
cap('head', [0, 1.715, -0.03], [0, 1.74, 0.11], 0.07, 0.066, 'hair', 0.95, 1);
cap('head', [0, 1.7, 0.09], [0, 1.67, 0.21], 0.068, 0.022, 'hair', 0.8, 1);
cap('head', [0, 1.76, 0.02], [0, 1.80, 0.17], 0.045, 0.012, 'hair', 0.7, 1);
for (const s of [1, -1]) {
  const R = s > 0, n = (r: BoneName, l: BoneName) => (R ? r : l);
  cap(n('armR', 'armL'), [s * 0.175, 1.405, 0], [s * 0.37, 1.22, 0], 0.062, 0.043, 'arm');
  cap(n('foreR', 'foreL'), [s * 0.375, 1.215, 0], [s * 0.53, 1.06, 0], 0.044, 0.034, 'fore');
  // The line hand wears a heavy gauntlet; the other only a wrap.
  if (R) cap('foreR', [0.445, 1.145, 0], [0.525, 1.065, 0], 0.052, 0.062, 'gaunt');
  else cap('foreL', [-0.47, 1.12, 0], [-0.525, 1.065, 0], 0.044, 0.044, 'gaunt');
  cap(n('handR', 'handL'), [s * 0.555, 1.035, 0], [s * 0.605, 0.985, -0.006], 0.044, 0.036, 'hand', 1, 1.1);
  cap(n('legR', 'legL'), [s * 0.095, 0.9, 0], [s * 0.11, 0.55, -0.01], 0.1, 0.084, 'pants');
  cap(n('shinR', 'shinL'), [s * 0.11, 0.52, -0.01], [s * 0.115, 0.27, 0.008], 0.086, 0.08, 'pants');
  cap(n('shinR', 'shinL'), [s * 0.115, 0.24, 0.01], [s * 0.115, 0.13, 0.012], 0.058, 0.046, 'cuff');
  cap(n('footR', 'footL'), [s * 0.115, 0.085, 0.04], [s * 0.118, 0.07, -0.13], 0.062, 0.054, 'shoe', 0.95, 1);
  cap(n('footR', 'footL'), [s * 0.115, 0.045, 0.055], [s * 0.118, 0.045, -0.145], 0.048, 0.046, 'shoe', 1.12, 1);
}

const ab = new THREE.Vector3(), ap = new THREE.Vector3();
function dist(p: THREE.Vector3, q: Prim) {
  ab.subVectors(q.b, q.a); ap.subVectors(p, q.a);
  const t = clamp(ap.dot(ab) / ab.lengthSq());
  const x = (ap.x - ab.x * t) / q.sx, y = ap.y - ab.y * t, z = (ap.z - ab.z * t) / q.sz;
  return (Math.hypot(x, y, z) - lerp(q.r0, q.r1, t)) * Math.min(1, q.sx, q.sz);
}
function field(p: THREE.Vector3) {
  let d = 1e3; const k = 0.022;
  for (const q of prims) { const e = dist(p, q), h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * 0.25; }
  return d;
}

/** Costume is painted by rest-pose position, so seams follow the body when it bends. */
function paint(p: THREE.Vector3, tag: string, out: THREE.Color) {
  const ax = Math.abs(p.x);
  switch (tag) {
    case 'pants': return out.copy(K.pants).lerp(K.coral, p.y > 0.6 && p.y < 0.86 && ax > 0.165 ? 1 : 0).lerp(K.teal, p.y > 0.42 && p.y < 0.5 ? 0.9 : 0);
    case 'belt': return out.copy(p.y > 1.035 && p.y < 1.085 ? K.coral : K.ink);
    case 'top': {
      if (Math.abs(ax - 0.075) < 0.017 || Math.abs(p.y - 1.225) < 0.016) return out.copy(K.ink); // harness
      if (p.y > 1.33) return out.copy(K.coral);
      return out.copy(ax > 0.105 ? K.teal : K.suit);
    }
    case 'neck': return out.copy(p.y < 1.47 ? K.ink : K.skin);
    case 'head': return p.z < 0.035 && p.y > 1.625 && p.y < 1.69 ? out.copy(K.visor) : p.z > 0.03 || p.y > 1.7 ? out.copy(K.hair) : out.copy(K.skin);
    case 'hair': return out.copy(K.hair).lerp(K.hairTip, smooth(0.11, 0.2, p.z));
    case 'arm': return out.copy(p.y > 1.33 ? K.coral : p.y > 1.315 ? K.ink : K.skin);
    case 'fore': return out.copy(K.skin);
    case 'gaunt': return out.copy(p.y < 1.085 ? K.coral : K.ink);
    case 'hand': return out.copy(K.ink);
    case 'cuff': return out.copy(p.y > 0.2 ? K.ink : K.suit);
    case 'shoe': return out.copy(p.y < 0.035 ? K.sole : p.y < 0.052 ? K.coral : p.z > 0.05 ? K.teal : p.z < -0.13 ? K.coral : K.suit);
  }
  return out.set(1, 0, 1);
}

let cached: THREE.BufferGeometry | null = null;
/** Meshes the sculpt with surface nets, then skins it by distance to each limb. */
export function bodyGeometry() {
  if (cached) return cached;
  const h = 0.0165, lo = new THREE.Vector3(-0.68, -0.02, -0.24), nx = Math.ceil(1.36 / h), ny = Math.ceil(1.88 / h), nz = Math.ceil(0.52 / h);
  const X = nx + 1, Y = ny + 1, F = new Float32Array(X * Y * (nz + 1)).fill(1), p = new THREE.Vector3();
  const id = (i: number, j: number, k: number) => i + X * (j + Y * k);
  for (let k = 0; k <= nz; k += 1) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) F[id(i, j, k)] = field(p.set(lo.x + i * h, lo.y + j * h, lo.z + k * h));
  const vert = new Int32Array(F.length).fill(-1), pos: number[] = [], idx: number[] = [];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    let n = 0, x = 0, y = 0, z = 0;
    const c = (a: number, b: number, d: number) => F[id(i + a, j + b, k + d)];
    for (let e = 0; e < 12; e++) {
      const ax = e >> 2, u = e & 1, v = (e >> 1) & 1;
      const A = ax === 0 ? [0, u, v] : ax === 1 ? [u, 0, v] : [u, v, 0], B = ax === 0 ? [1, u, v] : ax === 1 ? [u, 1, v] : [u, v, 1];
      const f0 = c(A[0], A[1], A[2]), f1 = c(B[0], B[1], B[2]);
      if (f0 < 0 === f1 < 0) continue;
      const t = f0 / (f0 - f1); n++; x += lerp(A[0], B[0], t); y += lerp(A[1], B[1], t); z += lerp(A[2], B[2], t);
    }
    if (n) { vert[id(i, j, k)] = pos.length / 3; pos.push(lo.x + (i + x / n) * h, lo.y + (j + y / n) * h, lo.z + (k + z / n) * h); }
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz; k++) for (let j = 1; j < ny; j++) for (let i = 1; i < nx; i++) {
    const s = F[id(i, j, k)] < 0;
    if (s !== F[id(i + 1, j, k)] < 0) quad(vert[id(i, j - 1, k - 1)], vert[id(i, j, k - 1)], vert[id(i, j, k)], vert[id(i, j - 1, k)], !s);
    if (s !== F[id(i, j + 1, k)] < 0) quad(vert[id(i - 1, j, k - 1)], vert[id(i, j, k - 1)], vert[id(i, j, k)], vert[id(i - 1, j, k)], s);
    if (s !== F[id(i, j, k + 1)] < 0) quad(vert[id(i - 1, j - 1, k)], vert[id(i, j - 1, k)], vert[id(i, j, k)], vert[id(i - 1, j, k)], !s);
  }
  const nor: number[] = [], color: number[] = [], si: number[] = [], sw: number[] = [], c = new THREE.Color(), q = new THREE.Vector3(), e = 0.004;
  for (let v = 0; v < pos.length; v += 3) {
    p.set(pos[v], pos[v + 1], pos[v + 2]);
    const g = new THREE.Vector3(field(q.copy(p).setX(p.x + e)) - field(q.copy(p).setX(p.x - e)), field(q.copy(p).setY(p.y + e)) - field(q.copy(p).setY(p.y - e)), field(q.copy(p).setZ(p.z + e)) - field(q.copy(p).setZ(p.z - e))).normalize();
    nor.push(g.x, g.y, g.z);
    const w = new Float32Array(BONE_NAMES.length); let best = 1e3, tag = '';
    for (const r of prims) { const d = dist(p, r); if (d < best) { best = d; tag = r.tag; } const b = BONE_NAMES.indexOf(r.bone); w[b] = Math.max(w[b], Math.exp(-Math.max(0, d) * 62)); }
    const top = [...w.keys()].sort((a, b) => w[b] - w[a]).slice(0, 4), sum = top.reduce((s, b) => s + w[b] * w[b], 0);
    for (const b of top) { si.push(b); sw.push((w[b] * w[b]) / sum); }
    paint(p, tag, c); color.push(c.r, c.g, c.b);
  }
  const G = new THREE.BufferGeometry();
  G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  G.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); G.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); G.setIndex(idx);
  return (cached = G);
}
