import { Vector3 } from 'three';
import { P } from '../../core/math';
import { C, Kit, type BuiltLevel, type Paint } from '../kit';
import { spires } from './course';

const F = new Vector3(0, 0, -1), v = (x: number, y: number, f: number) => new Vector3(x, y, -f);

/**
 * STORMREACH. The same sky on a worse day: crosswinds come in waves and very little stays where it is.
 *  I   The Breakwater — ride the long rail through the first gusts.
 *  II  The Mill       — thrown off a wheel into three sockets that will not hold.
 *  III The Eye        — a curling wall, a climbing rail, and one shot through the storm.
 */
export function buildStorm(): BuiltLevel {
  const k = new Kit();
  const mast = (x: number, y: number, f: number, to: Vector3, hue: Paint) => { k.column(P(x, 0, f), y, 1.9, hue, { cap: true }); k.beam(P(x, y - 3, f), to, 1.1, 1.4, (s) => (Math.floor(s / 4) % 2 ? hue as typeof C.coral : C.cream)); };

  // ---- I. The Breakwater -----------------------------------------------------
  k.zone('break');
  k.deck(P(0, 0, 0), 12, { hue: 'teal' });
  k.sail(P(0, -6, 0), 20, 0.35, 2.75, 16);
  k.checkpoint({ name: 'Start', pos: P(0, 0, 0), dir: F, radius: 1, spawn: P(0, 0.95, -4), yaw: 0, killY: -34 });
  k.lessons.push({ pos: P(0, 0, 0), radius: 12, keys: 'The wind comes in **waves**. Go in the lull, or lean into it', touch: 'The wind comes in **waves**. Go in the lull, or lean into it' });
  k.slider('z1', P(0, 20, 36), P(2, 26, 92), 24);
  mast(-15, 29, 30, P(0, 22.6, 32), C.coral); mast(17, 34, 96, P(2.2, 28.6, 96), C.teal);
  k.gust(P(-46, 6, 62), P(46, 10, 62), 28, 17, 5.2);
  k.gate(P(0.5, -2.5, 74), v(0, 0, 1), 5.4, 0);
  k.deck(P(0, -14, 70), 9, { hue: 'coral' }); k.wind(P(2, -13.5, 86), P(3, 12, 102), 5, 24, 70);
  k.deck(P(3, 4, 138), 13, { hue: 'coral' });
  k.checkpoint({ name: 'The Mill', pos: P(3, 10, 130), dir: F, radius: 50, spawn: P(3, 4.95, 134), yaw: 0, killY: -22 });

  // ---- II. The Mill --------------------------------------------------------------
  k.zone('mill');
  k.carousel('m', P(3, 30, 184), 12, 3, 1.15, C.teal);
  k.arch(P(3, 46, 184), 27, F, { w: 6, h: 4.4, hue: C.coral }); k.beam(P(3, 44.5, 184), P(3, 33, 184), 1.4, 1.4, C.ink);
  k.gust(P(50, 14, 262), P(-50, 14, 262), 36, 15, 4.6, 0.35);
  k.lessons.push({ pos: P(3, 4, 138), radius: 13, keys: '**Amber** sockets hold for a moment, then **break**. Use them and go', touch: '**Amber** sockets hold for a moment, then **break**. Use them and go' });
  for (const [id, x, y, f, side, hue] of [['f1', 7, 28, 238, 1, C.orange], ['f2', -7, 30, 278, -1, C.teal], ['f3', 5, 32, 318, 1, C.coral]] as const) {
    k.fragile(id, P(x, y, f)); mast(x + side * 14, y + 8, f, P(x, y + 2.1, f), hue);
  }
  k.gate(P(1.5, 7, 258), v(-0.2, 0.3, 1), 5, 2); k.gate(P(-4, 11, 298), v(-0.1, 0.3, 1), 5, 2);
  // Below: ground, and a wall to run.
  k.deck(P(0, -10, 222), 10, { hue: 'teal' });
  k.runWall([P(13, -4, 236), P(16, -3, 252), P(16, -2, 268), P(13, -1, 284)], 13, C.orange, 24);
  k.deck(P(2, -9, 300), 10, { hue: 'coral' }); k.wind(P(2, -8.4, 306), P(3, 16, 332), 5, 25, 80);
  k.deck(P(0, 4, 362), 13, { hue: 'teal' });
  k.checkpoint({ name: 'The Eye', pos: P(0, 10, 354), dir: F, radius: 50, spawn: P(0, 4.95, 357), yaw: -0.25, killY: -24 });
  k.sail(P(0, -2, 362), 21, 2.4, 4.2, 16);

  // ---- III. The Eye -----------------------------------------------------------------
  k.zone('eye');
  k.runWall([P(16, 4, 370), P(20, 4.5, 385), P(20, 5, 403), P(13, 5.5, 420)], 17, C.coral, 22);
  k.gust(P(-50, 24, 430), P(50, 24, 430), 34, 15, 4.8, 0.6);
  k.slider('z2', P(4, 22, 438), P(-3, 54, 492), 19);
  mast(-16, 32, 432, P(4, 22.6, 433), C.teal); mast(15, 64, 497, P(-3, 58, 497), C.orange);
  k.gate(P(-4.5, 13, 475), v(0, 0.6, 1), 5.4, 1);
  k.deck(P(24, -14, 440), 9, { hue: 'coral' }); k.wind(P(22, -13.5, 452), P(8, 44, 500), 5.5, 28, 80);
  k.deck(P(-3, 30, 526), 13, { hue: 'coral' });
  k.checkpoint({ name: 'Landfall', pos: P(-3, 36, 518), dir: F, radius: 50, spawn: P(-3, 30.95, 521), yaw: 0, killY: -6 });
  k.carousel('e', P(-3, 62, 582), 12, 4, -1.1, C.orange);
  k.arch(P(-3, 74, 582), 30, F, { w: 6, h: 4.4, hue: C.coral }); k.beam(P(-3, 72.5, 582), P(-3, 64, 582), 1.4, 1.4, C.ink);
  k.gust(P(56, 46, 600), P(-56, 46, 600), 36, 16, 5.6, 0.1);
  k.gate(P(-3, 40, 620), v(0, 0.2, 1), 5.4, 0);
  k.deck(P(-3, 6, 590), 9, { hue: 'teal' }); k.wind(P(-3, 6.4, 596), P(-3, 44, 624), 5.5, 27, 85);

  k.zone('landfall');
  k.deck(P(-3, 22, 684), 20, { hue: 'teal' });
  k.ring(P(-3, 36, 674), v(0, 0, 1), 17, 4.4, C.coral, false);
  for (const s of [-1, 1]) k.column(P(-3 + s * 25, 0, 674), 48, 2, s > 0 ? C.teal : C.coral, { cap: true });
  k.checkpoint({ name: 'Finish', pos: P(-3, 32, 674), dir: F, radius: 60, spawn: P(-3, 22.95, 678), yaw: 0, killY: -30 });
  k.sail(P(-3, 14, 684), 27, 3.5, 5.9, 20);

  k.island(P(-48, -14, 60), 16, 41, { trees: 8, fall: 0.2 }); k.island(P(52, -20, 150), 15, 42, { trees: 7, fall: 3 });
  k.island(P(-50, -16, 330), 17, 43, { trees: 8, fall: 0.3 }); k.island(P(56, -8, 480), 15, 44, { trees: 7, fall: 2.9 }); k.island(P(-52, 2, 640), 17, 45, { trees: 9, fall: 0.1 });
  k.zone('far'); k.citadel(P(-170, -10, 260), 1.7, 46); k.citadel(P(180, 0, 430), 1.8, 47); k.citadel(P(20, 20, 960), 2.8, 48); k.citadel(P(-200, 0, 720), 1.7, 49);
  spires(k, 51, -60, 860);
  const sim = k.finishLevel('storm', 'Stormreach', true, { gold: 36, silver: 52, bronze: 85 }); sim.storm = 1;
  return { sim, kit: k };
}
