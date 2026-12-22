import { Vector3 } from 'three';
import { P, lerp, rng } from '../../core/math';
import { C, Kit, type BuiltLevel, type Paint } from '../kit';
import { spires } from './course';

const F = new Vector3(0, 0, -1), v = (x: number, y: number, f: number) => new Vector3(x, y, -f);
const HUES = [C.coral, C.teal, C.orange], HUE_NAMES = ['coral', 'teal', 'coral'] as const;

export type PieceKind = 'swing' | 'double' | 'amber' | 'rail' | 'wheel' | 'lift' | 'wall';
/** One set piece, from the centre of its launch deck to the centre of the next. */
export interface Piece { kind: PieceKind; x: number; y: number; f: number; side: number; h: number; dx: number; nx: number; ny: number; nf: number; hue: number; gust: number }
export interface DailySpec { day: string; pieces: Piece[]; storm: number; seed: number }

/** Seconds a clean, unhurried pass takes. Medals are built from these. */
const PAR: Record<PieceKind, number> = { swing: 4.4, double: 5.6, amber: 5.4, rail: 5.2, wheel: 4.8, lift: 3.6, wall: 5.4 };
const TITLE = ['The Cast', 'The Reach', 'The Turn', 'The Last Throw'];

export const today = (d = new Date()) => d.toISOString().slice(0, 10);
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/** The whole course is a function of the date, so everyone gets the same one and nothing is fetched. */
export function dailySpec(day: string): DailySpec {
  const seed = hash('slingline/' + day), r = rng(seed), pick = <T>(a: T[]) => a.splice(Math.floor(r() * a.length), 1)[0], span = (a: number, b: number) => lerp(a, b, r());
  const bag: PieceKind[] = ['double', 'amber', 'rail', 'wheel', 'lift', 'wall'], kinds: PieceKind[] = [pick(['swing', 'double', 'rail'])];
  bag.splice(bag.indexOf(kinds[0]), kinds[0] === 'swing' ? 0 : 1);
  while (kinds.length < 4) kinds.push(pick(bag));
  if (kinds[3] === 'lift') [kinds[2], kinds[3]] = [kinds[3], kinds[2]]; // finish on a flight, not on an elevator
  let x = 0, y = 0, f = 0; const storm = r() < 0.4 ? span(0.5, 1) : 0, pieces: Piece[] = [];
  kinds.forEach((kind, i) => {
    const side = r() < 0.5 ? -1 : 1, home = -Math.sign(x) * Math.min(6, Math.abs(x) * 0.4);
    const size: Record<PieceKind, [number, number, number]> = { swing: [span(84, 90), span(-3, 3), 22], double: [span(124, 132), span(-4, 1), 23], amber: [span(122, 128), span(-4, 1), 23], rail: [span(130, 136), span(-3, 2), 21], wheel: [span(88, 94), span(-7, -2), 26], lift: [38, span(18, 24), 0], wall: [65, -10, 0] };
    const [len, rise, h] = size[kind], nx = kind === 'wall' ? x + side * 2 : x + home + span(-5, 5);
    pieces.push({ kind, x, y, f, side, h: h + (h ? span(-1, 1.5) : 0), dx: span(-3, 3), nx, ny: y + rise, nf: f + len, hue: (i + Math.floor(r() * 3)) % 3, gust: storm && kind !== 'lift' && kind !== 'wall' && r() < 0.6 ? side * span(7, 11) : 0 });
    x = nx; y += rise; f += len;
  });
  return { day, pieces, storm, seed };
}

export function buildDaily(day = today()): BuiltLevel {
  const spec = dailySpec(day), k = new Kit(), r = rng(spec.seed ^ 0x9e37), stripe = (h: Paint) => (s: number) => (Math.floor(s / 4) % 2 ? (h as typeof C.coral) : C.cream);
  const deck = (x: number, y: number, f: number, i: number) => {
    k.deck(P(x, y, f), 12, { hue: HUE_NAMES[i % 3] }); if (!i) k.sail(P(x, y - 6, f), 20, 0.35, 2.75, 16);
    k.checkpoint({ name: TITLE[i], pos: P(x, y + 7, f - 7), dir: F, radius: i ? 55 : 1, spawn: P(x, y + 0.95, f - 4), yaw: 0, killY: y - 36 });
  };
  const hang = (id: string, x: number, y: number, f: number, side: number, hue: Paint, amber: boolean) => {
    if (amber) k.fragile(id, P(x, y, f), undefined, 2.3); // longer than elsewhere: these are met from a standing start
    else k.anchor(id, P(x, y, f), P(x, y + 6, f));
    k.column(P(x + side * 15, 0, f), y + 10, 1.8, hue, { cap: true }); k.beam(P(x + side * 15, y + 7, f), P(x - side * 2, y + (amber ? 2.6 : 6.6), f), 1.2, 1.5, stripe(hue));
  };
  spec.pieces.forEach((p, i) => {
    const { x, y, f, side, h } = p, hue = HUES[p.hue], ax = (x + p.nx) / 2 + p.dx, id = `d${i}`;
    k.zone(id); deck(x, y, f, i);
    if (p.kind === 'swing') hang(id + 'a', ax, y + h, f + 40, side, hue, false);
    if (p.kind === 'double' || p.kind === 'amber') { hang(id + 'a', x + side * 5, y + h, f + 40, side, hue, p.kind === 'amber'); hang(id + 'b', p.nx - side * 5, y + h + 2, f + 84, -side, HUES[(p.hue + 1) % 3], p.kind === 'amber'); k.gate(P((x + p.nx) / 2, y + 4, f + 62), v(0, 0.15, 1), 5, 2); }
    if (p.kind === 'rail') { const a = P(x, y + h - 1, f + 34), b = P(p.nx, y + h + 5, f + 90); k.slider(id + 'a', a, b, 23); for (const [q, s] of [[a, side], [b, -side]] as const) { k.column(v(q.x + s * 15, 0, -q.z + s * side * 3), q.y + 10, 1.8, hue, { cap: true }); k.beam(v(q.x + s * 15, q.y + 5, -q.z + s * side * 3), v(q.x, q.y + 2.8, -q.z + s * side * 3), 1.1, 1.4, stripe(hue)); } }
    if (p.kind === 'wheel') { const c = P((x + p.nx) / 2, y + h, f + 46); k.carousel(id + 'a', c, 11, 3, side * 1.1, hue); k.arch(c.clone().setY(c.y + 16), 27, F, { w: 5, h: 4, hue }); k.beam(c.clone().setY(c.y + 14.5), c.clone().setY(c.y + 3), 1.4, 1.4, C.ink); }
    if (p.kind === 'lift') { k.wind(P(x + side * 1, y - 8, f + 18), P((x + p.nx) / 2, p.ny + 7, f + 20), 5, 25, 85); k.ring(P((x + p.nx) / 2, y + 12, f + 19), new Vector3(0, 1, 0), 9, 2, hue, false); }
    if (p.kind === 'wall') { k.runWall([P(x + side * 15, y, f + 5), P(x + side * 18, y + 0.5, f + 20), P(x + side * 18, y + 1, f + 36), P(x + side * 15, y + 1.5, f + 49)], 17, hue, 22); }
    if (p.gust) k.gust(P((x + p.nx) / 2 - Math.sign(p.gust) * 44, y + 8, (f + p.nf) / 2), P((x + p.nx) / 2 + Math.sign(p.gust) * 44, y + 8, (f + p.nf) / 2), 28, Math.abs(p.gust), 5, i * 0.3);
    // Always a way back up from a missed catch, except where the piece is itself a lift.
    if (p.nf - f > 82) { const m = f + (p.nf - f) * 0.55; k.deck(P(x - side * 9, y - 19, m), 7.5, { hue: HUE_NAMES[(i + 1) % 3] }); k.wind(P(x - side * 9, y - 18.4, m + 6), P(p.nx - side * 3, Math.max(p.ny, y) + 9, p.nf - 19), 4.6, 27, 80); }
    k.island(P(x + side * -(44 + r() * 14), y - 16 - r() * 10, f + 30), 12 + r() * 6, (spec.seed + i * 13) % 9973, { trees: 6, fall: side > 0 ? 0.3 : 2.9 });
  });
  const e = spec.pieces[3], x = e.nx, y = e.ny, f = e.nf;
  k.zone('finish'); k.deck(P(x, y, f + 6), 19, { hue: 'teal' }); k.ring(P(x, y + 13, f - 3), v(0, 0, 1), 17, 4.4, HUES[e.hue], false); k.sail(P(x, y - 8, f + 6), 27, 3.5, 5.9, 20);
  for (const s of [-1, 1]) k.column(P(x + s * 25, 0, f - 3), y + 24, 2, s > 0 ? C.teal : C.coral, { cap: true });
  k.checkpoint({ name: 'Finish', pos: P(x, y + 9, f - 5), dir: F, radius: 55, spawn: P(x, y + 0.95, f), yaw: 0, killY: y - 40 });
  k.zone('far'); for (let i = 0; i < 4; i++) k.citadel(P((i % 2 ? 1 : -1) * (150 + r() * 70), -10 + r() * 20, 80 + i * 170), 1.4 + r(), (spec.seed >>> i) % 9973);
  spires(k, spec.seed % 9973, -60, f + 300);
  const par = 2.5 + spec.pieces.reduce((t, p) => t + PAR[p.kind], 0), sim = k.finishLevel('daily', 'Daily Line', true, { gold: Math.round(par * 1.15), silver: Math.round(par * 1.6), bronze: Math.round(par * 2.5) });
  sim.storm = spec.storm;
  return { sim, kit: k };
}
