import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics } from '../src/sim/physics';
import { Pilot } from '../src/sim/pilot';
import { Session } from '../src/sim/session';
import { BUILD, COURSES, DAILY_SECTIONS } from '../src/world/catalog';
import { buildDaily, dailySpec } from '../src/world/levels/daily';
import * as routes from './routes';

beforeAll(initPhysics);

describe('the course list', () => {
  for (const c of COURSES) it(`describes ${c.name} as it is built`, () => {
    const sim = BUILD[c.id]().sim;
    expect(sim.name).toBe(c.name); expect(sim.medals).toEqual(c.medals); expect(sim.checkpoints.length - 1).toBe(c.sections.length); expect(sim.finish).toBe(true);
  });
});

describe('new courses', () => {
  for (const id of ['climb', 'storm', 'reverse'] as const) it(`${id} can be finished in gold time without a recovery`, () => {
    const s = new Session(BUILD[id]().sim), p = new Pilot(s, routes[id]);
    while (!p.done && s.time < 90 && s.stats.recoveries === 0) p.step();
    expect(s.finished, p.log.slice(-6).join('\n')).toBe(true);
    expect(s.time).toBeLessThan(s.level.medals!.gold); expect(s.splits.length).toBe(s.level.checkpoints.length - 1);
  });
});

describe('after a fall', () => {
  // Checkpoints put you back standing still, so every section must be finishable from there. Where each script picks up:
  const from = { course: ['main', 0, 8, 13], climb: ['climb', 0, 4, 8, 17], storm: ['storm', 1, 4, 13, 19], reverse: ['reverse', 0, 2, 13] } as const;
  for (const [id, [route, ...starts]] of Object.entries(from) as [keyof typeof from, (typeof from)[keyof typeof from]][]) it(`${id} can be picked up from every checkpoint`, () => {
    const sim = BUILD[id]().sim; expect(starts.length).toBe(sim.checkpoints.length - 1);
    starts.forEach((k, c) => {
      const s = new Session(sim); s.practice = c; s.restart(); const p = new Pilot(s, routes[route].slice(k)); let fell = false;
      while (!p.done && !s.sectionDone && !fell && s.time < 30) { p.step(); fell = s.events.some((e) => e.type === 'recover'); s.events.length = 0; }
      expect(s.sectionDone || s.finished, `${sim.checkpoints[c].name}\n${p.log.join('\n')}`).toBe(true); s.free();
    });
  });
});

describe('Daily Line', () => {
  const days = Array.from({ length: 24 }, (_, i) => new Date(Date.UTC(2027, 0, 3 + i * 15)).toISOString().slice(0, 10));
  it('is the same for everyone on one day and different on the next', () => {
    expect(dailySpec(days[0])).toEqual(dailySpec(days[0])); expect(dailySpec(days[0])).not.toEqual(dailySpec(days[1]));
    const [a, b] = [buildDaily(days[0]).sim, buildDaily(days[0]).sim]; expect(a.colliders.length).toBe(b.colliders.length); expect(a.colliders.at(-1)!.vertices).toEqual(b.colliders.at(-1)!.vertices);
  });
  it('can be finished on days sampled across a year', () => {
    for (const day of days) { const sim = buildDaily(day).sim, s = new Session(sim), log = routes.flyDaily(s, dailySpec(day)); expect(s.finished, `${day}\n${log.slice(-6).join('\n')}`).toBe(true); expect(sim.checkpoints.length - 1).toBe(DAILY_SECTIONS.length); s.free(); }
  });
});

describe('section practice', () => {
  it('starts at the section, stops at the next checkpoint, and restarts there', () => {
    const s = new Session(BUILD.course().sim); s.practice = 1; s.restart();
    expect(s.player.pos.distanceTo(s.level.checkpoints[1].spawn)).toBeLessThan(1);
    const from = routes.main.findIndex((m) => m.to.z < s.level.checkpoints[1].spawn.z - 4), p = new Pilot(s, routes.main.slice(from));
    let done: { index: number; time: number } | null = null;
    while (!done && s.time < 40) { p.step(); for (const e of s.events) if (e.type === 'section') done = e; s.events.length = 0; if (p.i >= routes.main.length - from) break; }
    if (!done) { // whichever way the script goes, crossing the checkpoint is what ends it
      const c = s.level.checkpoints[2]; s.player.pos.copy(c.pos).addScaledVector(c.dir, -0.6); s.player.vel.copy(c.dir).multiplyScalar(20);
      for (let i = 0; i < 30 && !done; i++) { s.step({ ...p.input(), tether: false }); for (const e of s.events) if (e.type === 'section') done = e; }
    }
    expect(done).toMatchObject({ index: 1 }); expect(s.sectionDone).toBe(true); expect(s.finished).toBe(false);
    s.restart(); expect(s.sectionDone).toBe(false); expect(s.time).toBe(0); expect(s.checkpoint).toBe(1);
  });
});
