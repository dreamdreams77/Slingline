import type { Vector3 } from 'three';
import { S as C1 } from '../src/world/levels/climb';
import type { DailySpec } from '../src/world/levels/daily';
import { P } from '../src/core/math';
import { Pilot, after, past, rising, type Move } from '../src/sim/pilot';
import type { Session } from '../src/sim/session';

const Q = (x: number, y: number, f: number) => P(x, y, f + 36);
const start: Move[] = [
  { to: P(0, 0, 60), until: past(52), note: 'run' },
  { to: P(0, 0, 80), jump: true, until: past(56) },
];
const cradle: Move[] = [
  { to: P(2, 5, 114), hold: 'A1', until: rising(0.5, 84), note: 'A1' },
  { to: P(3, 5, 146), until: past(120) },
  { to: P(2, 6, 177), hold: 'A2', until: rising(0.5, 146), note: 'A2' },
  { to: P(0, 5, 200), until: past(182) },
  { to: P(-2, 10, 240), hold: 'A3', until: rising(0.3, 208), note: 'A3' },
  { to: P(0, 3, 262), open: 1, until: (s) => s.player.grounded, note: 'terrace' },
];
const spindles: Move[] = [
  { to: Q(4, 3, 240), until: past(273.5) },
  { to: Q(5, 3, 250), jump: true, until: after(0.35) },
  { to: Q(22, 9, 266), hold: 'S1', until: (s) => s.player.vel.x > 0 && s.player.vel.z > -s.player.vel.x * 0.3, note: 'S1' },
  { to: Q(38, 9, 266), until: (s) => s.player.pos.x > 33, note: 'mid' },
  { to: Q(40, 11, 290), hold: 'S2', until: (s) => s.player.vel.x < 0 && s.player.vel.z > s.player.vel.x * 0.3, note: 'S2' },
  { to: Q(26, 11, 290), until: (s) => s.player.pos.x < 32, note: 'mid' },
  { to: Q(8, 10, 325), hold: 'S3', until: past(337), note: 'S3' },
  { to: Q(6, 1, 348), until: (s) => s.player.grounded, note: 'foot' },
];
const plunge: Move[] = [
  { to: Q(6, 1, 352), until: past(382) },
  { to: Q(6, 52, 372), until: (s) => s.player.pos.y > 53.5, note: 'lift' },
  { to: Q(6, 52, 440), until: past(456), note: 'chute' },
  { to: Q(6, 12, 474), until: past(506), note: 'jet' },
  { to: Q(6, 24, 556), hold: 'M', until: rising(0.5, 546), note: 'M' },
  { to: Q(6, 30, 588), until: past(628) },
  { to: Q(6, 14, 690), hold: 'L', until: rising(0.35, 658), note: 'L' },
  { to: Q(6, 10, 700), until: past(728) },
];
export const main: Move[] = [...start, ...cradle, ...spindles, ...plunge];
const grounded = (s: { player: { grounded: boolean } }) => s.player.grounded;
/** Low road: no swings until the lift. */
export const low: Move[] = [
  { to: P(3, 0, 50), until: past(38), note: 'run' },
  { to: P(11, -17, 72), open: 1, until: grounded, note: 'drop' },
  { to: P(20, -17, 87), until: past(84) }, { to: P(25, -18, 107), until: past(104) }, { to: P(24, -18, 140), until: past(130) },
  { to: P(23, -17, 146), jump: true, until: past(140) }, { to: P(22, -17, 152), until: past(152) },
  { to: P(19, -15, 170), jump: true, until: past(166) }, { to: P(18, -15, 176), until: past(174) },
  { to: P(17, -15, 184), jump: true, until: past(182) }, { to: P(13, -14, 198), until: past(196) }, { to: P(6, -12, 216), until: past(214) },
  { to: P(1, -12, 236), until: past(234) }, { to: P(0, 2, 262), until: past(250), note: 'lift' },
  { to: P(0, 3, 262), open: 1, until: grounded, note: 'terrace' },
  ...spindles, ...plunge,
];
/** High rail: big release off A1, two rails, straight onto the terrace. */
export const high: Move[] = [
  ...start,
  { to: P(-30, 5, 105), hold: 'A1', tuck: 0.6, until: rising(0.5, 84), note: 'A1' },
  { to: P(-50, 20, 115), until: past(96) },
  { to: P(-29, 24, 150), hold: 'H1', tuck: 1, until: rising(0.35, 112), note: 'H1' },
  { to: P(-24, 22, 172), until: past(164) },
  { to: P(-6, 14, 262), hold: 'H2', until: past(189), note: 'H2' },
  { to: P(-2, 14, 262), until: past(238) },
  { to: P(0, 3, 262), open: 1, until: grounded, note: 'terrace' },
  ...spindles, ...plunge,
];
/** The needle: over the weave on two crane sockets. */
export const needle: Move[] = [
  ...start, ...cradle.slice(0, 4),
  { to: P(-2, 14, 240), hold: 'A3', until: rising(0.5, 208), note: 'A3' },
  { to: Q(5, 25, 262), until: past(262) },
  { to: Q(5, 19, 284), hold: 'N1', until: rising(0.4, 299), note: 'N1' },
  { to: Q(5, 25, 304), until: past(322) },
  { to: Q(6, 10, 342), hold: 'N2', until: rising(0.0, 341), note: 'N2' },
  { to: Q(6, 1, 348), open: 1, until: grounded, note: 'foot' },
  ...plunge,
];
/** Missed the big catch: balcony and lift back into the flight section. */
export const balcony: Move[] = [
  ...start, ...cradle, ...spindles, ...plunge.slice(0, 3),
  { to: Q(26, -8, 480), until: past(480) },
  { to: Q(29, -9, 490), open: 1, until: grounded, note: 'balcony' },
  { to: Q(30, -9, 492), until: past(526) }, { to: Q(24, -9, 512), until: past(546) }, { to: Q(27, -9, 534), until: past(568) },
  { to: Q(23, -9, 557), until: past(590) }, { to: Q(6, 30, 600), until: past(622), note: 'lift' },
  ...plunge.slice(-2),
];
export const tutorial: Move[] = [
  { to: P(0, 0, 20), until: past(8) }, { to: P(0, 0, 24), jump: true, until: past(20), note: 'gap' },
  { to: P(0, 0, 40), until: past(30) }, { to: P(0, 0, 40), jump: true, until: past(33) },
  { to: P(0, 0, 78), hold: 'a1', until: rising(0.4, 49), note: 'a1' }, { to: P(0, 0, 90), until: past(76) }, { to: P(0, 0, 90), open: 1, until: grounded, note: 'deck' },
  { to: P(0, 0, 114), until: past(100) }, { to: P(0, 0, 114), jump: true, until: past(103) },
  { to: P(0, 2, 143), hold: 'b1', until: rising(0.45, 122), note: 'b1' }, { to: P(0, 0, 164), until: past(146) },
  { to: P(0, 0, 198), hold: 'b2', until: rising(0.35, 164), note: 'b2' }, { to: P(0, -2, 198), open: 1, until: grounded, note: 'deck' },
  { to: P(0, 0, 214), until: past(206.5) }, { to: P(0, 0, 214), jump: true, until: past(209) },
  { to: P(0, 14, 246), hold: 'c1', tuck: 1, until: rising(0.6, 224), note: 'c1' }, { to: P(0, 14, 246), until: past(242) }, { to: P(0, 14, 246), open: 1, until: grounded, note: 'deck' },
  { to: P(2, 14, 264), until: past(254) }, { to: P(2, 14, 264), jump: true, until: after(0.3) },
  { to: P(28, 18, 284), hold: 'W', until: (s) => s.player.vel.x > 8 && -s.player.pos.z > 276, note: 'W' }, { to: P(48, 4, 284), until: grounded, note: 'deck' },
  { to: P(48, 4, 284), until: (s) => s.player.pos.distanceTo(P(48, 5, 284)) < 2 }, { to: P(48, 4, 330), until: past(307) }, { to: P(48, -11, 342), until: past(349), note: 'jet' }, { to: P(48, -36, 414), until: grounded, note: 'deck' },
  { to: P(48, -36, 411), until: (s) => s.player.speed < 12 && s.player.pos.distanceTo(P(48, -35, 411)) < 2.5 }, { to: P(48, -29, 450), my: 0, until: after(0.5) },
  { to: P(48, -29, 470), hold: 'd1', my: -1, until: (s) => s.player.planted && s.player.tether.charge > 0.93, note: 'draw' },
  { to: P(48, -29, 466), until: past(456) }, { to: P(48, -29, 466), open: 1, until: grounded, note: 'deck' },
  { to: P(48, -29, 492), until: past(476) }, { to: P(48, -29, 492), jump: true, until: past(479) },
  { to: P(48, -23, 533), hold: 'e1', until: (s, t) => t > 0.3 && past(506)(s) && s.player.vel.y > 9, note: 'swing' },
  { to: P(48, -23, 533), hold: 'e1', jump: true, until: after(0.05) }, { to: P(48, -23, 533), until: past(525) }, { to: P(48, -23, 533), open: 1, until: grounded, note: 'deck' },
  { to: P(53, -22, 543), until: past(541) }, { to: P(58, -19, 554), jump: true, until: (s) => !!s.player.wall || s.player.pos.y < -37, note: 'wall' },
  { to: P(58, -17, 602), until: past(573), note: 'run' }, { to: P(46, -29, 624), jump: true, until: after(0.1) }, { to: P(44, -32, 624), until: past(603), note: 'done' },
];

// --- Sunspire ---------------------------------------------------------------------

const planted = (q: number) => (s: { player: { planted: boolean; tether: { charge: number } } }) => s.player.planted && s.player.tether.charge > q;
const near = (p: Vector3, d: number) => (s: { player: { pos: Vector3 } }) => s.player.pos.distanceTo(p) < d;
export const climb: Move[] = [
  { to: C1(30, 31), my: 0, until: after(0.1) },
  { to: C1(30, 31), hold: 'p1', my: -1, until: planted(0.95), note: 'draw' },
  { to: C1(30, 31), until: after(0.05) }, { to: C1(52, 13), until: near(C1(52, 13), 13) }, { to: C1(52, 13), open: 1, until: grounded, note: 'lift ledge' },
  { to: C1(60, 13), until: (s) => s.player.pos.distanceTo(C1(60, 13)) < 3 },
  { to: C1(74, 28), jump: true, until: after(0.12) },
  { to: C1(94, 48), hold: 'e1', tuck: 0.5, my: 0, until: (s) => s.player.pos.y > 33, note: 'lift' },
  { to: C1(108, 46), until: grounded, note: 'flank ledge' },
  { to: C1(117, 46, 45), until: near(C1(117, 46, 45), 2.5) },
  { to: C1(127, 51, 41), jump: true, until: (s) => !!s.player.wall, note: 'wall' },
  { to: C1(154, 57, 44), until: past(91), note: 'run' },
  { to: C1(166, 58, 53), jump: true, until: after(0.1) }, { to: C1(166, 58, 53), until: (s) => !!s.player.wall, note: 'wall 2' },
  { to: C1(194, 58, 51), until: (s) => s.player.pos.x < -2, note: 'run 2' },
  { to: C1(209, 45, 46), jump: true, until: after(0.1) }, { to: C1(209, 45), until: (s) => s.player.pos.y > 82, note: 'updraft' },
  { to: C1(233, 79), open: 1, until: grounded, note: 'crown ledge' },
  { to: C1(262, 104, 47), hold: 'q', my: -1, until: planted(0.95), note: 'draw' },
  { to: C1(262, 100, 47), until: after(0.45) },
  { to: C1(300, 100), hold: 'q', until: (s, t) => t > 0.5 && s.player.vel.y > 4, note: 'wheel' },
  { to: C1(304, 93), until: grounded, note: 'ledge' },
  { to: C1(311, 93), until: near(C1(311, 93), 3) }, { to: C1(328, 118), jump: true, until: after(0.15) },
  { to: C1(338, 118), hold: 'j1', tuck: 0.6, until: (s, t) => t > 0.9 && s.player.vel.y > 6 && s.player.vel.x > 3 && s.player.tether.charge > 0.4, note: 'swing' },
  { to: C1(354, 118), hold: 'j1', jump: true, until: after(0.05), note: 'line jump' },
  { to: C1(356, 105), until: grounded, note: 'last ledge' },
  { to: C1(357, 105, 49), until: after(0.15) },
  { to: P(0, 158, 37), hold: 'top', my: -1, until: planted(0.95), note: 'last draw' },
  { to: P(0, 140, 60), until: past(400), note: 'summit' },
];

// --- Stormreach ---------------------------------------------------------------------
export const storm: Move[] = [
  { to: P(0, 0, 20), until: past(9) }, { to: P(0, 5, 30), jump: true, until: after(0.25) },
  { to: P(2, 8, 130), hold: 'z1', until: (s, t) => t > 1 && s.player.vel.y > 4 && -s.player.pos.z > 88, note: 'rail' },
  { to: P(3, 5, 138), until: grounded, note: 'mill deck' },
  { to: P(3, 5, 150), until: past(147) }, { to: P(3, 8, 160), jump: true, until: after(0.25) },
  { to: P(6, 12, 238), hold: 'm', until: (s, t) => t > 0.6 && s.player.vel.y > 8 && -s.player.pos.z > 176, note: 'wheel' },
  { to: P(4, 12, 238), until: past(214) },
  { to: P(-2, 14, 278), hold: 'f1', until: rising(0.4, 238), note: 'f1' }, { to: P(-2, 14, 278), until: past(258) },
  { to: P(0, 14, 318), hold: 'f2', until: rising(0.4, 278), note: 'f2' }, { to: P(0, 14, 318), until: past(298) },
  { to: P(0, 14, 362), hold: 'f3', until: rising(0.3, 318), note: 'f3' },
  { to: P(0, 5, 362), open: 1, until: grounded, note: 'eye deck' },
  { to: P(12, 5, 375), until: past(370.5) }, { to: P(22, 8, 386), jump: true, until: (s) => !!s.player.wall, note: 'wall' },
  { to: P(19, 12, 404), until: past(402), note: 'run' }, { to: P(0, 20, 440), jump: true, until: after(0.25) },
  { to: P(-3, 24, 500), hold: 'z2', tuck: 0.6, until: (s, t) => t > 0.8 && s.player.pos.y > 14 && s.player.vel.y > 8, note: 'rail 2' },
  { to: P(-3, 31, 526), until: past(516) }, { to: P(-3, 31, 526), open: 0.35, until: grounded, note: 'landfall deck' },
  { to: P(-3, 62, 575), hold: 'e', my: -1, until: planted(0.95), note: 'draw' }, { to: P(-3, 62, 582), until: after(0.5) },
  { to: P(-3, 40, 650), hold: 'e', until: rising(0.3, 585), note: 'wheel 2' }, { to: P(-3, 24, 690), until: past(680) },
];

// --- Meridian Reversed ----------------------------------------------------------------
const up = (sine: number, f: number) => (s: { player: { pos: Vector3; vel: Vector3; speed: number } }) => -s.player.pos.z < f && s.player.vel.y > s.player.speed * sine;
const back = (f: number) => (s: { player: { pos: Vector3 } }) => -s.player.pos.z < f;
export const reverse: Move[] = [
  { to: Q(6, 5, 670), until: back(705) }, { to: Q(6, 5, 650), until: back(692) }, { to: Q(6, 20, 640), jump: true, until: after(0.3) },
  { to: Q(6, 30, 588), hold: 'L', until: (s) => s.player.vel.y > 9 && -s.player.pos.z < 632, note: 'L' },
  { to: Q(6, 26, 540), until: back(585) },
  { to: Q(6, 18, 470), hold: 'M', until: (s) => s.player.vel.y > 6 && -s.player.pos.z < 520, note: 'M' },
  { to: Q(6, 24, 450), until: back(488), note: 'jet' }, { to: Q(6, 54, 380), until: back(414), note: 'up the chute' },
  { to: Q(6, 54, 340), until: back(400) }, { to: Q(5, 38, 304), jump: true, until: after(0.4) },
  { to: Q(5, 24, 284), hold: 'N2', until: (s) => s.player.vel.y > 6 && -s.player.pos.z < 338, note: 'N2' },
  { to: Q(5, 24, 262), until: back(322) },
  { to: Q(0, 10, 226), hold: 'N1', until: (s) => s.player.vel.y > 2 && -s.player.pos.z < 298, note: 'N1' },
  { to: Q(0, 3, 226), open: 1, until: grounded, note: 'terrace' },
  { to: P(-2, 3, 240), until: back(250) }, { to: P(-4, 8, 230), jump: true, until: after(0.25) },
  { to: P(2, 8, 177), hold: 'A3', until: up(0.45, 206), note: 'A3' }, { to: P(4, 8, 146), until: back(172) },
  { to: P(2, 6, 114), hold: 'A2', until: up(0.45, 144), note: 'A2' }, { to: P(1, 8, 84), until: back(110) },
  { to: P(0, 6, 40), hold: 'A1', until: up(0.5, 82), note: 'A1' }, { to: P(0, 2, 0), until: back(5) },
];

// --- Daily Line: written by the same numbers that build it ------------------------------------
export function dailyPiece(spec: DailySpec, i: number, lift = 0.4): Move[] {
  const out: Move[] = [], p = spec.pieces[i]; {
    const id = `d${i}a`, end = P(p.nx, p.ny + 1, p.nf), go = (f: number) => p.f + f;
    const leap = (x: number, y: number): Move[] => [{ to: P(x, y, go(30)), until: past(go(8.5)) }, { to: P(x, y, go(30)), jump: true, until: after(0.25) }];
    const land: Move[] = [{ to: end, until: past(p.nf - 14) }, { to: end, open: 0.5, until: (s) => s.player.grounded || s.finished, note: p.kind }, { to: end, until: (s) => near(end, 5.5)(s) && s.player.speed < 15 }];
    if (p.kind === 'swing') out.push(...leap(p.x, p.y), { to: P(p.nx, p.ny + 6, p.nf), hold: id, until: rising(lift, go(42)) }, ...land);
    if (p.kind === 'double' || p.kind === 'amber') { const m = P((p.x + p.nx) / 2, p.y + 5, go(62)); out.push(...leap(p.x, p.y), { to: m, hold: id, until: rising(lift, go(41)) }, { to: m, until: past(go(60)) }, { to: P(p.nx, p.ny + 6, p.nf), hold: `d${i}b`, until: rising(lift, go(85)) }, ...land); }
    if (p.kind === 'rail') out.push(...leap(p.x, p.y), { to: P(p.nx, p.ny + 4, p.nf), hold: id, until: (s, t) => t > 1 && s.player.vel.y > 4 && -s.player.pos.z > go(85) }, ...land);
    if (p.kind === 'wheel') out.push(...leap(p.x, p.y), { to: P(p.nx, p.ny + 6, p.nf), hold: id, until: (s, t) => t > 0.6 && s.player.vel.y > 7 + (lift - 0.4) * 30 && -s.player.pos.z > go(46) }, ...land);
    if (p.kind === 'lift') out.push({ to: P((p.x + p.nx) / 2, p.y, go(19)), until: past(go(9)) }, { to: P((p.x + p.nx) / 2, p.y, go(19)), jump: true, until: after(0.2) }, { to: P((p.x + p.nx) / 2, p.y, go(20)), until: (s) => s.player.pos.y > p.ny + 3 }, { to: end, until: grounded, note: 'lift' }, { to: end, until: (s) => near(end, 5.5)(s) && s.player.speed < 15 });
    if (p.kind === 'wall') out.push({ to: P(p.x + p.side * 10, p.y + 1, go(3)), until: near(P(p.x + p.side * 10, p.y + 1, go(3)), 1.6) }, { to: P(p.x + p.side * 21, p.y, go(24)), jump: true, until: (s) => !!s.player.wall }, { to: P(p.x + p.side * 17, p.y, go(42)), until: past(go(37)) }, { to: end, jump: true, until: after(0.25) }, ...land);
  }
  if (i === 3) out.push({ to: P(p.nx, p.ny + 1, p.nf + 20), until: past(1e6) });
  return out;
}

/** Flies a day the way a person would: miss, go back to the checkpoint, let go a little differently. */
export function flyDaily(s: Session, spec: DailySpec): string[] {
  const log: string[] = []; let tries = 0;
  for (let i = 0; i < 4 && !s.finished && s.time < 90; ) {
    const p = new Pilot(s, dailyPiece(spec, i, [0.4, 0.55, 0.28, 0.2][tries % 4])), was = s.stats.recoveries; let t = 0;
    while (!p.done && s.stats.recoveries === was && t++ < 120 * 14) p.step();
    if (s.stats.recoveries !== was || t >= 120 * 14) { if (s.stats.recoveries === was) s.recover(); log.push(`${spec.pieces[i].kind}@${i}`); tries = s.checkpoint === i ? tries + 1 : 0; i = s.checkpoint; } else { i++; tries = 0; }
  }
  return log;
}

/** Where each script picks up again from a standstill at each checkpoint. */
export const pickUp = { course: [0, 8, 13], climb: [0, 4, 8, 17], storm: [1, 4, 13, 19], reverse: [0, 2, 13], tutorial: [0, 1, 1, 1, 6, 16, 23, 29, 34] } as const;
