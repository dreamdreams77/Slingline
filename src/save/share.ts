import { GHOST_HZ, GhostPlayer, GhostRecorder } from './ghost';
import { Vector3 } from 'three';

/**
 * A run as text. Everything travels in the code itself: no accounts, no server.
 * Position is kept 15 times a second at 1/16 m, stored as second differences (small when you fly
 * smoothly, which is most of the time) and deflated. Codes come from strangers, so decoding
 * checks sizes and ranges before anything is believed.
 */
export interface SharedRun { level: string; time: number; ghost: string }
const MAGIC = 0x53, VERSION = 1, STEP = 2, Q = 16, MAX_CODE = 60000, MAX_FRAMES = 15 * 60 * 6, LEVEL = /^[a-z]{3,10}(-\d{4}-\d{2}-\d{2})?$/;

const pump = async (b: Uint8Array, s: CompressionStream | DecompressionStream, max: number) => {
  const w = s.writable.getWriter(); w.write(b as BufferSource).catch(() => {}); w.close().catch(() => {});
  const r = s.readable.getReader() as ReadableStreamDefaultReader<Uint8Array>, parts: Uint8Array[] = []; let n = 0;
  for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > max) { void r.cancel(); throw new Error('too large'); } parts.push(value); }
  const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
};
const toText = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode(...b.subarray(i, i + 4096)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const fromText = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

class Out {
  b: number[] = [];
  int(n: number) { let z = n < 0 ? -n * 2 - 1 : n * 2; while (z > 127) { this.b.push((z & 127) | 128); z = Math.floor(z / 128); } this.b.push(z); }
}
class In {
  i = 0; constructor(private b: Uint8Array) {}
  byte() { if (this.i >= this.b.length) throw new Error('short'); return this.b[this.i++]; }
  int() { let z = 0, m = 1, c; do { c = this.byte(); z += (c & 127) * m; m *= 128; if (m > 2 ** 35) throw new Error('bad'); } while (c & 128); return z % 2 ? -(z + 1) / 2 : z / 2; }
}

export async function encodeRun(run: SharedRun): Promise<string> {
  const g = new GhostPlayer(run.ghost), n = Math.floor((g.frames - 1) / STEP), o = new Out(), last = [0, 0, 0], slope = [0, 0, 0], piv = [0, 0, 0];
  o.b.push(MAGIC, VERSION, run.level.length, ...[...run.level].map((c) => c.charCodeAt(0))); o.int(Math.round(run.time * 1000)); o.int(n);
  for (let k = 0; k < n; k++) {
    const f = g.at((k * STEP) / GHOST_HZ)!, p = [f.pos.x, f.pos.y, f.pos.z].map((x) => Math.round(x * Q));
    o.b.push(f.flags & 15);
    p.forEach((x, a) => { const d = x - last[a]; o.int(d - slope[a]); slope[a] = d; last[a] = x; });
    if (f.pivot) [f.pivot.x, f.pivot.y, f.pivot.z].forEach((x, a) => { const v = Math.round(x * 4); o.int(v - piv[a]); piv[a] = v; });
  }
  return toText(await pump(Uint8Array.from(o.b), new CompressionStream('deflate-raw'), 1e7));
}

/** Accepts a bare code or a whole link. Resolves to null for anything that is not a run. */
export async function decodeRun(text: string): Promise<SharedRun | null> {
  try {
    const code = (/[#&?]g=([\w-]+)/.exec(text)?.[1] ?? text).replace(/\s+/g, ''); if (!code || code.length > MAX_CODE || !/^[\w-]+$/.test(code)) return null;
    const i = new In(await pump(fromText(code), new DecompressionStream('deflate-raw'), 400000));
    if (i.byte() !== MAGIC || i.byte() !== VERSION) return null;
    let level = ''; for (let k = i.byte(); k > 0; k--) level += String.fromCharCode(i.byte());
    const time = i.int() / 1000, n = i.int(); if (!LEVEL.test(level) || !(time > 3 && time < 3600) || !(n > 10 && n <= MAX_FRAMES)) return null;
    const last = [0, 0, 0], slope = [0, 0, 0], piv = [0, 0, 0], rec = new GhostRecorder(); let old: Vector3 | null = null;
    for (let k = 0; k < n; k++) {
      const flags = i.byte() & 15; for (let a = 0; a < 3; a++) { slope[a] += i.int(); last[a] += slope[a]; if (Math.abs(last[a]) > 800 * Q) return null; }
      const p = new Vector3(last[0] / Q, last[1] / Q, last[2] / Q); let q: Vector3 | null = null;
      if (flags & 8) { for (let a = 0; a < 3; a++) { piv[a] += i.int(); if (Math.abs(piv[a]) > 3200) return null; } q = new Vector3(piv[0] / 4, piv[1] / 4, piv[2] / 4); }
      if (old) for (let s = 1; s < STEP; s++) rec.push(old.distanceTo(p) > 8 ? old : old.clone().lerp(p, s / STEP), flags, q);
      rec.push(p, flags, q); old = p;
    }
    return { level, time, ghost: rec.encode() };
  } catch { return null; }
}
