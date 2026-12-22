import { Vector3 } from 'three';

export const GHOST_HZ = 30;
const S = 40, W = 7; // 1/40 m resolution; x y z flags px py pz
export interface GhostFrame { pos: Vector3; vel: Vector3; flags: number; pivot: Vector3 | null }
export const G = { ground: 1, dive: 2, brake: 4, line: 8 };

export class GhostRecorder {
  data: number[] = [];
  clear() { this.data = []; }
  push(p: Vector3, flags: number, pivot: Vector3 | null) { const q = pivot ?? p; this.data.push(p.x * S, p.y * S, p.z * S, flags, q.x * S, q.y * S, q.z * S); }
  encode() { const b = new Uint8Array(Int16Array.from(this.data, Math.round).buffer); let s = ''; for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode(...b.subarray(i, i + 4096)); return btoa(s); }
}

export class GhostPlayer {
  private d: Int16Array;
  constructor(s: string) { const r = atob(s), b = new Uint8Array(r.length); for (let i = 0; i < r.length; i++) b[i] = r.charCodeAt(i); this.d = new Int16Array(b.buffer, 0, b.length >> 1); }
  get frames() { return Math.floor(this.d.length / W); }
  at(time: number): GhostFrame | null {
    const f = time * GHOST_HZ, i = Math.floor(f), t = f - i;
    if (i < 0 || i + 1 >= this.frames) return null;
    const v = (k: number, o = 0) => new Vector3(this.d[k * W + o] / S, this.d[k * W + o + 1] / S, this.d[k * W + o + 2] / S);
    const a = v(i), b = v(i + 1), vel = b.clone().sub(a).multiplyScalar(GHOST_HZ), flags = this.d[i * W + 3];
    if (vel.length() > 90) vel.set(0, 0, 0); // recovery cut
    return { pos: a.lerp(b, t), vel, flags, pivot: flags & G.line ? v(i, 4) : null };
  }
}
