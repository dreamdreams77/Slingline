import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics } from '../src/sim/physics';
import { Pilot } from '../src/sim/pilot';
import { Session } from '../src/sim/session';
import { buildCourse } from '../src/world/levels/course';
import type { LevelSim } from '../src/world/types';
import * as routes from './routes';

let level: LevelSim;
beforeAll(async () => { await initPhysics(); level = buildCourse().sim; });

const fly = (moves: typeof routes.main) => {
  const s = new Session(level), p = new Pilot(s, moves);
  while (!p.done && s.time < 150 && s.stats.recoveries === 0) p.step();
  return { finished: s.finished, time: s.time, stats: s.stats, splits: s.splits, log: p.log };
};

describe('Coral Meridian', () => {
  for (const name of ['main', 'low', 'high', 'needle', 'balcony'] as const) {
    it(`can be finished without a recovery: ${name}`, () => {
      const r = fly(routes[name]);
      expect(r.finished, r.log.slice(-6).join('\n')).toBe(true);
      expect(r.splits.length).toBe(3);
    });
  }
  it('is deterministic', () => expect(fly(routes.main).time).toBe(fly(routes.main).time));
  it('pays for skill: needle < main < low road, across medal bands', () => {
    const t = [routes.needle, routes.main, routes.low].map((r) => fly(r).time);
    expect(t[0]).toBeLessThan(t[1]); expect(t[1]).toBeLessThan(t[2]);
    expect(t[1]).toBeLessThan(level.medals!.gold); expect(t[2]).toBeGreaterThan(level.medals!.gold);
  });
});

describe('First Line', () => {
  it('teaches every station and can be finished in one pass', async () => {
    const { buildTutorial } = await import('../src/world/levels/training');
    const s = new Session(buildTutorial().sim), p = new Pilot(s, routes.tutorial);
    while (!p.done && s.time < 90 && s.stats.recoveries === 0) p.step();
    expect(s.finished, p.log.slice(-5).join('\n')).toBe(true);
    expect(s.level.lessons.length).toBe(6);
  });
});
