import { Vector3 } from 'three';
import { P, rng } from '../../core/math';
import { C, Kit, type BuiltLevel } from '../kit';

const F = new Vector3(0, 0, -1), Q = (x: number, y: number, f: number) => P(x, y, f + 36), v = (x: number, y: number, f: number) => new Vector3(x, y, -f);

/**
 * CORAL MERIDIAN
 *  I   The Cradle   — broad open swings under four great arches. High rail / arches / low road.
 *  II  The Spindles — tight wraps round five posts. Weave through, or thread the needle above.
 *  III The Plunge   — lift, dive, one enormous catch, and flight.
 */
export const buildCourse = () => meridian(false);
/** The same architecture flown home: jets turned round, new ways up, its own clock. */
export const buildReverse = () => meridian(true);

function meridian(rev: boolean): BuiltLevel {
  const k = new Kit(), cps: Parameters<Kit['checkpoint']>[0][] = [];
  const checkpoint = (c: (typeof cps)[number]) => { cps.push(c); };
  /** Jets that only make sense one way. */
  const wind: Kit['wind'] = (a, b, ...o) => (rev ? k.wind(b, a, ...o) : k.wind(a, b, ...o)), onward: Kit['wind'] = (...a) => { if (!rev) k.wind(...a); };
  const gate: Kit['gate'] = (...a) => { if (!rev) k.gate(...a); };

  // ---- Start --------------------------------------------------------------
  k.zone('start');
  k.deck(P(0, 0, 0), 13);
  k.track([P(0, -0.15, 11), P(0, -0.6, 18), P(0, -4.5, 32), P(0, -7, 43), P(0, -6.6, 50), P(0, -5.6, 54)], 9);
  k.column(P(0, 0, 44), -9.4, 2.4, C.teal);
  k.sail(P(0, -7, 0), 21, 0.35, 2.75, 17);
  checkpoint({ name: 'Start', pos: P(0, 0, 0), dir: F, radius: 1, spawn: P(0, 0.95, -5), yaw: 0, killY: -34 });
  for (const s of [-1, 1]) { k.column(P(s * 13, 0, 15), 14, 1.5, s > 0 ? C.coral : C.teal, { cap: true }); }
  k.cable(P(-13, 15, 15), P(13, 15, 15), 2.5, 9);
  k.island(P(-34, -16, 34), 15, 11, { trees: 7, fall: 2.4 });
  k.island(P(36, -24, 20), 12, 12, { trees: 5 });

  // ---- I. The Cradle ---------------------------------------------------------
  k.zone('cradle');
  k.arch(P(0, 25, 84), 27, F, { w: 6, h: 4.4 });
  k.anchor('A1', P(0, 18, 84), P(0, 23.4, 84));
  k.arch(P(9, 32, 146), 27, v(0.12, 0, 1), { w: 6, h: 4.4, hue: C.teal });
  k.anchor('A2', P(6, 24, 146), P(6, 30.4, 146));
  k.arch(P(-4, 37, 208), 27, v(-0.12, 0, 1), { w: 6, h: 4.4, hue: C.orange });
  k.anchor('A3', P(-4, 28, 208), P(-4, 35.4, 208));
  gate(P(2, 3, 114), v(0.05, 0.25, 1), 4.6, 0);
  gate(P(2, 7, 177), v(-0.1, 0.25, 1), 4.6, 1);
  gate(P(-2, 12, 240), v(0.02, 0.1, 1), 4.6, 2);

  // High rail: out of reach unless the first release is good.
  for (const [id, x, y, f0, f1, hue] of [['H1', -24, 34, 98, 122, C.coral], ['H2', -19, 42, 176, 192, C.orange]] as const) {
    k.rail(id, P(x, y, f0), P(x, y + 1, f1));
    for (const f of [f0, f1]) { k.column(P(x - 14, 0, f), y + 4, 1.6, hue, { cap: true }); k.beam(P(x - 14, y + 1.9, f), P(x, y + 1.9, f), 0.9, 0.9, C.ink, { collide: false }); }
  }
  wind(P(-24, 10, 135), P(-23, 17, 168), 5.5, 46, 70);
  gate(P(-23.5, 14, 150), v(0.15, 0.15, 1), 4.4, 2);

  // Low road: slower, solid ground, always open.
  k.deck(P(11, -18.5, 72), 9, { hue: 'coral' });
  k.track([P(15, -18.4, 79), P(20, -17.5, 87.2), P(25, -18, 107.4), P(24, -18, 131.5)], 8, { hue: C.teal, piers: 24 });
  k.deck(P(23, -17, 146.6), 7.5, { hue: 'teal' });
  k.deck(P(19, -15.8, 169), 7, { hue: 'coral' });
  k.track([P(17, -15.6, 180.8), P(13, -14.5, 198.5), P(6, -12.5, 216.2), P(2, -12, 228.8)], 8, { piers: 20 });
  onward(P(1, -20, 236.5), P(1, 14, 244), 5, 21, 70);

  // Terrace.
  k.deck(Q(0, 2, 226), 13, { hue: 'teal' });
  checkpoint({ name: 'The Spindles', pos: Q(0, 8, 216), dir: F, radius: 60, spawn: Q(0, 2.95, 222), yaw: -0.35, killY: -13 });
  k.island(Q(-38, -14, 212), 16, 13, { trees: 8, fall: 3.6 });
  k.sail(Q(0, -4, 226), 20, 2.6, 4.3, 15);

  // ---- II. The Spindles --------------------------------------------------------
  k.zone('spindles');
  k.post('S1', Q(16, 0, 252), 2.6, -18, 26, [13]);
  k.post('S2', Q(46, 0, 276), 2.6, -18, 29, [15], C.teal);
  k.post('S3', Q(20, 0, 304), 2.6, -18, 31, [17], C.orange);
  k.deck(Q(35, 0, 265), 6.5, { hue: 'coral' });
  k.deck(Q(32, 1.5, 289), 6.5, { hue: 'teal' });
  gate(Q(25, 9, 264), v(0.95, 0, 0.3), 4.2, 1);
  gate(Q(36, 14, 288), v(-0.95, 0, 0.3), 4.6, 2);

  // The needle: straight over the top on two small sockets.
  // Two crane arms reach out over the weave.
  for (const [id, y, f, hue] of [['N1', 38, 262, C.teal], ['N2', 42, 304, C.coral]] as const) {
    k.anchor(id, Q(5, y, f), Q(5, y + 6.4, f));
    k.column(Q(-22, 0, f), y + 10, 1.8, hue, { cap: true });
    k.beam(Q(-25, y + 7, f), Q(9, y + 7, f), 1.3, 1.6, (s) => (Math.floor(s / 4) % 2 ? hue : C.cream));
    k.beam(Q(-22, y - 4, f), Q(-8, y + 6.4, f), 0.8, 0.8, C.ink);
  }
  gate(Q(5, 19, 284), v(0, 0.1, 1), 3.6, 0);
  k.island(Q(66, -20, 262), 14, 14, { trees: 6, fall: 0.2 });

  // Foot of the lift.
  k.deck(Q(6, 1, 340), 14, { hue: 'coral' });
  // A long tongue turns a steep exit from the last post into speed instead of a fall.
  k.track([Q(6, -5, 309), Q(6, -4.6, 314), Q(6, -1.4, 321), Q(6, 0.6, 327), Q(6, 0.9, 331)], 14, { hue: C.orange });
  k.column(Q(6, 0, 317), -5.4, 2.2, C.teal);
  checkpoint({ name: 'The Plunge', pos: Q(6, 10, 331), dir: F, radius: 60, spawn: Q(6, 1.95, 334), yaw: 0, killY: -24 });

  // ---- III. The Plunge ------------------------------------------------------------
  k.zone('plunge');
  onward(Q(6, 1.4, 349), Q(6, 48, 357), 5.2, 25, 85);
  k.ring(Q(6, 30, 354.5), new Vector3(0, 1, 0), 9.5, 2.4, C.teal, false);
  for (const s of [-1, 1]) k.column(Q(6 + s * 13, 0, 354.5), 62, 2, s > 0 ? C.coral : C.teal, { cap: true });
  k.beam(Q(-7, 30, 354.5), Q(-3, 30, 354.5), 1.4, 1.4, C.ink); k.beam(Q(15, 30, 354.5), Q(19, 30, 354.5), 1.4, 1.4, C.ink);
  k.deck(Q(6, 52, 372), 10, { hue: 'teal' });
  // Downhill launch chute, then a slanting jetstream.
  k.track([Q(6, 51.8, 381), Q(6, 50.5, 388), Q(6, 42, 402), Q(6, 33, 414), Q(6, 29.5, 422)], 9, { hue: C.orange });
  k.column(Q(6, 0, 410), 32, 2.2, C.coral);
  if (rev) { k.wind(Q(6, 14, 482), Q(6, 33, 422), 6.5, 40, 80); k.wind(Q(6, 32, 420), Q(6, 56, 384), 5.5, 30, 80); } else k.wind(Q(6, 30, 428), Q(6, 15, 480), 6.5, 44, 60);
  gate(Q(6, 20, 463), v(0, -0.3, 1), 5, 0);

  // The Meridian: a ring sixty metres across with the catch at its crown.
  k.ring(Q(6, 28, 510), v(0, 0, 1), 33, 6.5, C.coral);
  k.anchor('M', Q(6, 50, 510), Q(6, 58.5, 510));
  k.column(Q(6 - 27, 0, 510), 6, 4, C.teal); k.column(Q(6 + 27, 0, 510), 6, 4, C.teal);

  // Safe line: a banked balcony that walks round to the same launch.
  k.track([Q(24, -8, 470), Q(30, -9, 490), Q(24, -9, 512), Q(27, -9, 534), Q(24, -8.5, 548)], 8, { hue: C.teal, piers: 26 });
  onward(Q(23, -17, 556), Q(18, 34, 566), 5, 28, 80);

  // Flight gates and the last, optional, catch.
  gate(Q(6, 24, 556), v(0, 0.35, 1), 5.6, 2);
  gate(Q(6, 30, 588), v(0, 0, 1), 5.6, 1);
  k.arch(Q(6, 54, 622), 30, F, { w: 6, h: 4.4, hue: C.teal });
  k.anchor('L', Q(6, 44, 622), Q(6, 52.4, 622));
  k.deck(Q(-16, 4, 606), 7, { hue: 'coral' });
  k.wind(Q(-16, 4.4, 606), Q(-14, 30, rev ? 600 : 612), 4, 24, 80);

  k.zone('finish');
  k.deck(Q(6, 6, 700), 20, { hue: 'coral' });
  k.track([Q(6, 5.8, 654), Q(6, 5.2, 664), Q(6, 5.4, 674), Q(6, 5.85, 682)], 11, { hue: C.orange });
  k.column(Q(6, 0, 660), 3, 2.6, C.teal);
  k.ring(Q(6, 19, 690), v(0, 0, 1), 17, 4.4, C.orange, false);
  checkpoint({ name: 'Finish', pos: Q(6, 16, 690), dir: F, radius: 60, spawn: Q(6, 6.95, 694), yaw: 0, killY: -40 });
  k.sail(Q(6, -1, 700), 27, 3.5, 5.9, 20);
  for (const s of [-1, 1]) { k.column(Q(6 + s * 25, 0, 690), 32, 2, s > 0 ? C.teal : C.coral, { cap: true }); k.cable(Q(6 + s * 25, 33, 690), Q(6 + s * 8, 35, 690), 1.5, 5); }
  k.island(Q(-38, -8, 690), 18, 15, { trees: 9, fall: 3.3 });
  k.island(Q(52, -14, 660), 16, 16, { trees: 8, fall: 0 });
  k.island(Q(-40, -22, 480), 17, 17, { trees: 8, fall: 3.1 });
  k.island(Q(58, -20, 560), 13, 18, { trees: 6 });
  k.island(Q(-46, -20, 330), 15, 19, { trees: 7, fall: 2.8 });

  if (rev) { // three ways up that the outward run never needed
    k.wind(Q(23, -8, 462), Q(8, 32, 440), 5, 27, 80);
    k.wind(P(9, -18, 62), P(4, 5, 42), 5, 24, 75);
    k.anchor('R1', P(0, 15, 34)); k.beam(P(-14, 15.8, 15), P(0, 16.6, 34), 1, 1.2, C.cream);
  }
  if (rev) for (const [x, y, f, dx, dy, st] of [[6, 19, 556, 0, -0.1, 2], [6, 19, 462, 0, 0.3, 0], [5.4, 31, 320, 0, -1, 2], [5, 5, 284, 0, 0.2, 2], [-1.5, 1, 142, 0.1, 0.2, 2], [5, 6, 78, -0.1, 0.2, 0]] as const) k.gate(Q(x, y, f), v(dx, dy, -1), 5.2, st);
  k.zone('far-a');
  k.citadel(P(-150, -10, 330), 1.5, 21); k.citadel(P(190, 0, 460), 1.7, 22);
  k.zone('far-b');
  k.citadel(P(60, 10, 980), 2.6, 23); k.citadel(P(-210, -10, 760), 1.8, 24); k.citadel(P(170, -20, 120), 1.2, 25);
  spires(k, 31, -60, 860);

  if (rev) {
    const at = (name: string, pos: Vector3, spawn: Vector3, killY: number, radius = 60) => k.checkpoint({ name, pos, dir: v(0, 0, -1), radius, spawn, yaw: Math.PI, killY });
    at('Start', Q(6, 6, 700), Q(6, 6.95, 702), -40, 1); at('The Dive', Q(6, 58, 380), Q(6, 52.95, 374), -24);
    at('The Cradle', Q(0, 8, 236), Q(0, 2.95, 230), -34); at('Finish', P(0, 8, 9), P(0, 0.95, 3), -34);
  } else cps.forEach((c) => k.checkpoint(c));
  const sim = rev ? k.finishLevel('reverse', 'Meridian Reversed', true, { gold: 35, silver: 49, bronze: 78 }) : k.finishLevel('course', 'Coral Meridian', true, { gold: 38, silver: 52, bronze: 78 });
  return { sim, kit: k };
}

/** Lone background columns that give the depth something to scale against. */
export function spires(k: Kit, seed: number, f0: number, f1: number) {
  const rnd = rng(seed);
  for (let i = 0; i < 26; i++) {
    const s = i % 2 ? 1 : -1, x = s * (75 + rnd() * 130), f = f0 + ((i + rnd()) / 26) * (f1 - f0);
    k.column(P(x, 0, f), -20 + rnd() * 65, 2.5 + rnd() * 3.5, [C.coral, C.teal, C.orange][i % 3], { cap: true, collide: false });
  }
}
