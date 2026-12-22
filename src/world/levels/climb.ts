import { Vector3 } from 'three';
import { P } from '../../core/math';
import { C, Kit, type BuiltLevel } from '../kit';
import { spires } from './course';

const CF = 60, R = 46, rad = Math.PI / 180;
/** A point on the spiral: degrees round the tower, height, distance out. */
export const S = (deg: number, y: number, r = R) => P(Math.sin(deg * rad) * r, y, CF - Math.cos(deg * rad) * r);
/** Direction of travel there. */
const T = (deg: number, rise = 0) => new Vector3(Math.cos(deg * rad), rise, -Math.sin(deg * rad)).normalize();
const Y = (deg: number) => -(90 - deg) * rad;

/**
 * SUNSPIRE. One tower, one and a bit turns, a hundred and thirty metres up.
 *  I   The Foot   — draw the line and fire yourself; ride the lift socket.
 *  II  The Flank  — run the walls.
 *  III The Crown  — the wheel, line jumps, and one last shot at the summit.
 */
export function buildClimb(): BuiltLevel {
  const k = new Kit();
  const ledge = (deg: number, y: number, r: number, hue: 'coral' | 'teal') => {
    k.deck(S(deg, y), r, { hue, stem: 'boss' });
    const a = S(deg, y - r * 0.3 - 3, R - r * 0.3), b = S(deg, y - r * 0.3 - 9, 11);
    k.beam(b, a, 2.2, 2.6, (s) => (Math.floor(s / 5) % 3 ? C.cream : hue === 'coral' ? C.coral : C.teal));
  };
  const cp = (name: string, deg: number, y: number, back = 3) => k.checkpoint({ name, pos: S(deg, y + 6), dir: T(deg), radius: 34, spawn: S(deg - back, y + 0.95), yaw: Y(deg), killY: y - 34 });

  k.zone('tower');
  k.deck(P(0, 123, CF), 20, { hue: 'coral' });
  k.column(P(0, 0, CF), 113, 9.5, C.coral);
  for (const [y, r, h] of [[-8, 25, C.teal], [34, 22, C.orange], [68, 20, C.coral], [100, 18, C.teal]] as const) k.ring(P(0, y, CF), new Vector3(0, 1, 0), r, 4, h);
  k.island(P(0, -22, CF), 34, 81, { trees: 0, fall: 4.4, depth: 34 });

  // ---- I. The Foot ----------------------------------------------------------
  k.zone('foot');
  k.deck(S(0, 0), 13, { hue: 'teal' });
  k.sail(S(0, -5), 21, 1.9, 4.0, 15);
  k.checkpoint({ name: 'Start', pos: S(0, 0), dir: T(0), radius: 1, spawn: S(0, 0.95), yaw: Y(0), killY: -30 });
  k.lessons.push({ pos: S(0, 0), radius: 13, keys: 'Hold **left mouse** on the socket, **back away with S** to draw the line, then let go', touch: 'Hold **Line** on the socket, **pull the stick back** to draw it, then let go' });
  k.anchor('p1', S(30, 31), S(30, 37));
  k.beam(S(30, 37.4), S(30, 37.4, 8), 1.3, 1.6, (s) => (Math.floor(s / 4) % 2 ? C.coral : C.cream));
  k.gate(S(30, 18.5, 42), T(28, 0.3), 5.2, 0);
  ledge(52, 12, 11, 'coral');
  cp('The Lift', 46, 12);
  k.lessons.push({ pos: S(52, 12), radius: 12, keys: 'This socket is on a rail. **Hang on** and it carries you up', touch: 'This socket is on a rail. **Hang on** and it carries you up' });
  k.slider('e1', S(74, 29, 47), S(74, 56, 47), 11, S(74, 0, 2.4).sub(S(74, 0, 0)).negate());
  k.beam(S(74, 27, 44), S(74, 27, 9), 1.2, 1.4, C.ink); k.beam(S(74, 60.5, 44), S(74, 60.5, 9), 1.2, 1.4, C.ink);
  k.wind(S(74, -8), S(74, 9), 7, 22, 60);
  ledge(108, 45, 11, 'teal');

  // ---- II. The Flank ----------------------------------------------------------
  k.zone('flank');
  cp('The Flank', 104, 45);
  k.lessons.push({ pos: S(108, 45), radius: 12, keys: 'Jump at the wall and keep moving: you **run along it**. **Space** kicks off', touch: 'Jump at the wall and keep moving: you **run along it**. **Jump** kicks off' });
  k.runWall([S(121, 50, 41), S(132, 51.5, 41), S(143, 53, 41), S(154, 54, 41)], 14, C.coral, 0);
  k.runWall([S(152, 51, 52), S(165, 51.5, 52), S(178, 52, 52), S(191, 52.5, 52)], 14, C.teal, 0);
  for (const [d, r, y] of [[124, 41, 44], [150, 41, 48], [158, 52, 44], [186, 52, 45]] as const) k.beam(S(d, y, r), S(d, y - 7, 10), 1.6, 2, C.cream);
  k.gate(S(151, 50.5, 46.5), T(154), 4.6, 2);
  k.anchor('w1', S(176, 78), S(176, 84)); k.beam(S(176, 84.4), S(176, 84.4, 8), 1.2, 1.5, C.cream); // the way over the top of both walls
  k.anchor('w0', S(132, 78), S(132, 84)); k.beam(S(132, 84.4), S(132, 84.4, 8), 1.2, 1.5, C.cream);
  ledge(213, 43, 12, 'coral');
  k.wind(S(209, 44), S(211, 82, 45), 4.6, 26, 90);
  ledge(233, 78, 11, 'teal');

  // ---- III. The Crown ------------------------------------------------------------
  k.zone('crown');
  cp('The Crown', 229, 78);
  k.carousel('q', S(266, 108, 47), 11, 3, -1.25, C.orange);
  k.beam(S(266, 112, 47), S(266, 112, 9), 1.6, 1.8, (s) => (Math.floor(s / 5) % 2 ? C.orange : C.cream));
  k.lessons.push({ pos: S(233, 78), radius: 12, keys: 'Catch the wheel and let it **throw** you. **Space** on a loaded line jumps upward', touch: 'Catch the wheel and let it **throw** you. **Jump** on a loaded line leaps upward' });
  ledge(262, 74, 8, 'coral');
  k.wind(S(262, 75), S(268, 97, 47), 4, 24, 80);
  ledge(304, 92, 11, 'coral');
  k.gate(S(286, 98), T(286, 0.2), 5.4, 1);
  k.anchor('j1', S(328, 121), S(328, 127)); k.beam(S(328, 127.4), S(328, 127.4, 7), 1.2, 1.5, C.cream);
  ledge(356, 104, 11, 'teal');
  k.wind(S(322, 84), S(325, 114), 6, 24, 75);
  k.anchor('top', P(0, 158, CF - 23), P(0, 160.6, CF - 23));
  for (const s of [-1, 1]) k.column(P(s * 17, 0, CF), 158, 1.6, s > 0 ? C.coral : C.teal, { cap: true, bottom: 122 });
  k.arch(P(0, 168, CF), 17, new Vector3(0, 0, -1), { w: 4, h: 3, hue: C.coral, legs: 122 });
  k.beam(P(0, 171, CF + 1), P(0, 160.4, CF - 24), 1.3, 1.6, (s) => (Math.floor(s / 4) % 2 ? C.coral : C.cream));

  k.zone('summit');
  k.checkpoint({ name: 'Summit', pos: P(0, 124.35, CF), dir: new Vector3(0, -1, 0), radius: 24, spawn: P(0, 124, CF), yaw: 0, killY: 90 });
  k.cable(P(-17, 158, CF), P(17, 158, CF), 3, 9);

  k.island(P(-82, 8, 20), 15, 82, { trees: 7, fall: 3 }); k.island(P(86, 30, 96), 14, 83, { trees: 7, fall: 0.2 });
  k.island(P(70, -14, -10), 16, 84, { trees: 8, fall: 0.6 }); k.island(P(-74, 62, 130), 13, 85, { trees: 6, fall: 2.8 });
  k.island(P(20, 84, 170), 12, 86, { trees: 6, fall: 1.4 });
  k.zone('far'); k.citadel(P(-220, 10, 260), 1.9, 87); k.citadel(P(230, 20, 60), 2, 88); k.citadel(P(30, 0, 420), 2.4, 89); k.citadel(P(-190, -10, -160), 1.6, 90);
  spires(k, 91, -260, 380);
  return { sim: k.finishLevel('climb', 'Sunspire', true, { gold: 36, silver: 52, bronze: 85 }), kit: k };
}
