import { Vector3 } from 'three';
import { P } from '../../core/math';
import { C, Kit, type BuiltLevel } from '../kit';
import { spires } from './course';

const F = new Vector3(0, 0, -1), v = (x: number, y: number, f: number) => new Vector3(x, y, -f);

/** FIRST LINE: nine rooms, one idea each. The gap is the lesson; the caption only names the button. */
export function buildTutorial(): BuiltLevel {
  const k = new Kit();
  const cp = (name: string, x: number, y: number, f: number, r: number, yaw: number, dir = F) => k.checkpoint({ name, pos: P(x, y + 6, f), dir, radius: 45, spawn: P(x, y + 0.95, f + r), yaw, killY: y - 26 });

  k.zone('t1');
  k.deck(P(0, 0, 0), 9);
  k.checkpoint({ name: 'Run', pos: P(0, 0, 0), dir: F, radius: 1, spawn: P(0, 0.95, -4), yaw: 0, killY: -26 });
  k.lessons.push({ pos: P(0, 0, 4), radius: 17, keys: '**WASD** to run, **Space** to jump the gap', touch: 'Left thumb runs. **Jump** clears the gap' });
  k.sail(P(0, -5, 0), 15, 0.5, 2.6, 13);
  k.deck(P(0, 0, 24), 7.5, { hue: 'teal' });
  cp('Swing', 0, 0, 18, 4, 0);
  k.arch(P(0, 23, 49), 21, F, { w: 5, h: 3.6 });
  k.anchor('a1', P(0, 16, 49), P(0, 21.4, 49));
  k.lessons.push({ pos: P(0, 0, 32), radius: 15, keys: 'Jump, then hold **left mouse** to catch the anchor. Let go **on the way up**', touch: 'Jump, then hold **Line** to catch the anchor. Let go **on the way up**' });
  k.deck(P(0, -2, 89), 15, { hue: 'coral' });
  k.wind(P(0, -24, 49), P(0, -4, 74), 7, 20, 60);

  k.zone('t2');
  cp('Chain', 0, -2, 80, 4, 0);
  k.arch(P(0, 23, 122), 21, F, { w: 5, h: 3.6, hue: C.teal }); k.anchor('b1', P(0, 15, 122), P(0, 21.4, 122));
  k.arch(P(0, 25, 164), 21, F, { w: 5, h: 3.6, hue: C.orange }); k.anchor('b2', P(0, 17, 164), P(0, 23.4, 164));
  k.gate(P(0, 2, 143), v(0, 0.2, 1), 4.6, 0);
  k.lessons.push({ pos: P(0, -2, 98), radius: 17, keys: 'Release one line, catch the next. The bottom of the arc is fastest', touch: 'Release one line, catch the next. The bottom of the arc is fastest' });
  k.deck(P(0, -2, 197), 14, { hue: 'teal' });
  k.wind(P(0, -26, 164), P(0, -4, 180), 7, 20, 60);

  k.zone('t3');
  cp('Reel', 0, -2, 188, 4, 0);
  k.arch(P(0, 40, 222), 22, F, { w: 5, h: 3.6 }); k.anchor('c1', P(0, 31, 222), P(0, 38.4, 222));
  k.lessons.push({ pos: P(0, -2, 202), radius: 17, keys: 'Hold **Shift** on the line to reel in. Shorter line, tighter and faster swing', touch: 'Slide your **Line** thumb **up** to reel in. Shorter line, faster swing' });
  k.deck(P(0, 13, 246), 10, { hue: 'coral' });

  k.zone('t4');
  cp('Wrap', 0, 13, 238, 4, -0.5);
  k.post('W', P(13, 0, 272), 2.6, -8, 34, [24]);
  k.lessons.push({ pos: P(0, 13, 250), radius: 17, keys: 'Bite the post’s collar and let the line **wind round it**. Leave when you face the gate', touch: 'Bite the post’s collar and let the line **wind round it**. Leave when you face the gate' });
  k.gate(P(27, 14, 281), v(1, 0.1, 0.25), 5.4, 1);
  k.deck(P(48, 4, 284), 14, { hue: 'teal' });
  k.sail(P(48, 3.4, 284), 14.4, -1.0, 1.0, 13); // a clean first release overshoots: let the wall have it
  k.wind(P(25, -18, 280), P(33, 8, 282), 8, 22, 70);

  k.zone('t5');
  k.checkpoint({ name: 'Dive', pos: P(39, 10, 284), dir: new Vector3(1, 0, 0), radius: 45, spawn: P(46, 4.95, 282), yaw: 0, killY: -46 });
  k.track([P(48, 3.8, 294), P(48, 2.8, 300), P(48, 0.5, 308)], 8);
  k.lessons.push({ pos: P(48, 4, 290), radius: 22, keys: 'In the air, **Shift** dives for speed and **right mouse** opens the air-brake', touch: 'In the air, hold **Dive** for speed and **Brake** to float down' });
  k.wind(P(48, -8, 313), P(48, -19, 364), 8, 38, 70);
  k.gate(P(48, -11.5, 342), v(0, -0.3, 1), 5, 2);
  k.deck(P(48, -36, 406), 18, { hue: 'coral' });
  k.wind(P(48, -66, 374), P(48, -35, 389), 8, 22, 75); // under the front edge, for anyone who dives too long
  k.ring(P(48, -24, 394), v(0, 0, 1), 15, 3.6, C.orange, false);

  k.zone('t6');
  k.checkpoint({ name: 'Draw', pos: P(48, -26, 394), dir: F, radius: 60, spawn: P(48, -35.05, 412), yaw: 0, killY: -48 });
  k.arch(P(48, 6, 440), 22, F, { w: 5, h: 3.6, hue: C.teal }); k.anchor('d1', P(48, -3, 440), P(48, 4.4, 440));
  k.lessons.push({ pos: P(48, -36, 408), radius: 19, keys: 'Hold **left mouse** on the socket, **back away with S** to draw the line, then **let go**', touch: 'Hold **Line** on the socket, **pull the stick back** to draw it, then **let go**' });
  k.deck(P(48, -30, 466), 13, { hue: 'teal' });

  k.zone('t7');
  cp('Leap', 48, -30, 459, 4, 0);
  k.arch(P(48, 9, 503), 22, F, { w: 5, h: 3.6, hue: C.orange }); k.anchor('e1', P(48, -2, 503), P(48, 7.4, 503));
  k.lessons.push({ pos: P(48, -30, 470), radius: 16, keys: 'Swing, and press **Space** as you rise: the pull goes into **height**', touch: 'Swing, and press **Jump** as you rise: the pull goes into **height**' });
  k.deck(P(48, -23, 533), 12, { hue: 'coral' });
  k.wind(P(48, -69, 503), P(48, -45, 512), 7, 20, 60);

  k.zone('t8');
  cp('Run the wall', 48, -23, 526, 4, 0);
  k.lessons.push({ pos: P(48, -23, 537), radius: 15, keys: 'Jump at the wall and keep moving: you **run along it**. **Space** kicks off', touch: 'Jump at the wall and keep moving: you **run along it**. **Jump** kicks off' });
  k.runWall([P(57, -18, 548), P(57.5, -17, 562), P(57, -17, 576), P(55.5, -18, 588)], 15, C.teal, 20);
  k.deck(P(44, -33, 614), 18, { hue: 'coral' });
  k.ring(P(44, -21, 602), v(0, 0, 1), 15, 3.6, C.orange, false);
  k.checkpoint({ name: 'Done', pos: P(44, -23, 602), dir: F, radius: 60, spawn: P(44, -32.05, 608), yaw: 0, killY: -63 });

  k.island(P(-32, -14, 40), 14, 31, { trees: 7, fall: 3.2 }); k.island(P(36, -16, 134), 15, 32, { trees: 8, fall: 0.3 });
  k.island(P(-36, -10, 214), 15, 33, { trees: 7, fall: 2.8 }); k.island(P(88, -18, 344), 14, 34, { trees: 6 });
  k.zone('far'); k.citadel(P(-160, -5, 274), 1.6, 35); k.citadel(P(30, 0, 880), 2.2, 36); k.island(P(4, -34, 500), 15, 38, { trees: 7, fall: 3.1 }); k.island(P(96, -20, 590), 15, 39, { trees: 6, fall: 0.2 }); k.citadel(P(190, -10, 194), 1.4, 37);
  spires(k, 61, -40, 760);
  return { sim: k.finishLevel('tutorial', 'First Line', true), kit: k };
}

/** THE YARD: no clock. Every toy within one swing of the middle. */
export function buildYard(): BuiltLevel {
  const k = new Kit();
  k.zone('y1');
  k.deck(P(0, 0, 0), 22, { hue: 'teal' });
  k.checkpoint({ name: 'Yard', pos: P(0, -500, 0), dir: F, radius: 1, spawn: P(0, 0.95, -8), yaw: 0, killY: -44 });
  k.lessons.push({ pos: P(0, 0, 0), radius: 9, keys: 'Nothing here is timed. **R** returns you to the middle', touch: 'Nothing here is timed. **Reset** returns you to the middle' });
  // A loop of four arches: a full lap can be flown without landing.
  const R = 74, arch = [C.coral, C.teal, C.orange, C.coral];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4, x = Math.cos(a) * R, f = Math.sin(a) * R, d = new Vector3(-Math.sin(a), 0, -Math.cos(a));
    k.arch(P(x, 26, f), 22, d, { w: 5, h: 3.6, hue: arch[i] }); k.anchor(`o${i}`, P(x, 18, f), P(x, 24.4, f));
    const b = a + Math.PI / 4, gx = Math.cos(b) * R, gf = Math.sin(b) * R;
    k.gate(P(gx, 5, gf), new Vector3(-Math.sin(b), 0, -Math.cos(b)), 5, i % 3);
    k.deck(P(gx, -8, gf), 6.5, { hue: i % 2 ? 'coral' : 'teal' });
  }
  k.zone('y2');
  k.post('Y1', P(-30, 0, 20), 2.6, -14, 24, [6, 17]); k.post('Y2', P(-44, 0, -4), 2.6, -14, 28, [8, 21], C.teal); k.post('Y3', P(-26, 0, -26), 2.6, -14, 22, [6, 16], C.orange);
  k.rail('YR', P(30, 22, -24), P(42, 22, 20)); k.column(P(29, 0, -28), 27, 1.8, C.coral, { cap: true }); k.column(P(43, 0, 24), 27, 1.8, C.teal, { cap: true });
  k.beam(P(29, 23.9, -28), P(43, 23.9, 24), 0.7, 0.9, C.ink, { collide: false });
  k.wind(P(0, 0.4, 14), P(0, 44, 14), 4.5, 24, 80);
  k.anchor('top', P(0, 46, 40)); k.column(P(0, 0, 52), 52, 2.4, C.coral, { cap: true }); k.beam(P(0, 49.4, 54), P(0, 49.4, 37), 1.3, 1.6, C.cream); k.beam(P(0, 47.6, 40), P(0, 49, 40), 0.6, 0.6, C.ink, { collide: false, up: new Vector3(1, 0, 0) });
  k.sail(P(0, -5, 0), 34, 3.7, 5.7, 20);
  k.island(P(120, -14, 30), 18, 41, { trees: 9, fall: 0.2 }); k.island(P(-122, -10, -20), 18, 42, { trees: 9, fall: 3 }); k.island(P(10, -16, 128), 16, 43, { trees: 8, fall: 1.5 });
  // Behind the main deck: the pieces that move, break, or can be run on.
  k.zone('y3');
  k.runWall([P(24, 1, -14), P(32, 1, -36), P(30, 1, -60), P(18, 1, -80)], 17, C.coral, 22);
  k.deck(P(0, -7, -96), 11, { hue: 'coral' }); k.wind(P(-2, -6.4, -88), P(-6, 22, -66), 5, 25, 80);
  k.carousel('yw', P(0, 26, -140), 11, 3, 1.1, C.teal); k.arch(P(0, 42, -140), 26, F, { w: 5, h: 4, hue: C.teal }); k.beam(P(0, 40.5, -140), P(0, 29, -140), 1.4, 1.4, C.ink);
  k.slider('ys', P(-24, 18, -106), P(-70, 32, -92), 21); k.column(P(-14, 0, -118), 27, 1.8, C.orange, { cap: true }); k.beam(P(-14, 24, -118), P(-20.5, 20.4, -107), 1, 1.3, C.cream); k.column(P(-80, 0, -78), 40, 1.8, C.teal, { cap: true }); k.beam(P(-80, 37, -78), P(-73, 34.4, -91), 1, 1.3, C.cream);
  for (const [i, x, f] of [[0, 46, -112], [1, 74, -84]] as const) { k.fragile(`yf${i}`, P(x, 20, f)); k.column(P(x + 12, 0, f - 8), 28, 1.7, C.coral, { cap: true }); k.beam(P(x + 12, 25, f - 8), P(x, 22.4, f), 1, 1.2, C.cream); }
  k.deck(P(0, -8, -184), 9, { hue: 'teal' }); k.wind(P(0, -7.4, -178), P(0, 26, -162), 5, 25, 80);
  k.zone('far'); k.citadel(P(-190, 0, 260), 1.8, 44); k.citadel(P(210, 5, 300), 2, 45); k.citadel(P(20, 0, -330), 1.7, 46);
  spires(k, 71, -320, 420);
  const sim = k.finishLevel('yard', 'The Yard', false); sim.loop = true;
  return { sim, kit: k };
}
