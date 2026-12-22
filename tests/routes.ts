import { P } from '../src/core/math';
import { after, past, rising, type Move } from '../src/sim/pilot';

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
  { to: P(48, 4, 284), until: (s) => s.player.pos.distanceTo(P(48, 5, 284)) < 2 }, { to: P(48, 4, 330), until: past(307) }, { to: P(48, -11, 342), until: past(349), note: 'jet' }, { to: P(48, -27, 414), until: past(396), note: 'done' },
];
